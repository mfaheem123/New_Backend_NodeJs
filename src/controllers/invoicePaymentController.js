const Stripe = require("stripe");
const pool = require("../db");
const CompanyConfig = require("../models/companyConfigurationModel");
const AccountInvoiceModel = require("../models/accountInvoiceModel");
const CustomerInvoiceModel = require("../models/customerInvoiceModel");

const stripeClientCache = new Map();

//---------------------------------------------------------
// HELPER FUNCTION: GET STRIPE INSTANCE AND FETCH INVOICE
//---------------------------------------------------------
function getStripeInstance(secretKey) {
  if (!secretKey || !secretKey.trim()) {
    throw new Error("Stripe secret key is not configured for this company.");
  }
  const key = secretKey.trim();
  if (!stripeClientCache.has(key)) {
    stripeClientCache.set(key, new Stripe(key));
  }
  return stripeClientCache.get(key);
}

//---------------------------------------------------------
// HELPER FUNCTION: FETCH INVOICE FOR PAYMENT
//---------------------------------------------------------
async function fetchInvoiceForPayment(invoiceType, invoiceId, companyId) {
  if (invoiceType === "account") {
    const res = await pool.query(
      `
      SELECT
        ai.id,
        ai.company_id,
        ai.subsidiary_id,
        ai.account_id,
        ai.invoice_number,
        ai.amount,
        ai.status,
        a.email,
        a.mobile,
        a.name
      FROM account_invoices ai
      LEFT JOIN accounts a ON a.id = ai.account_id
      WHERE ai.id = $1
        AND ($2::int IS NULL OR ai.company_id = $2)
      LIMIT 1
      `,
      [invoiceId, companyId || null],
    );
    return res.rows[0] || null;
  }

  if (invoiceType === "customer") {
    const res = await pool.query(
      `
      SELECT
        ci.id,
        ci.company_id,
        ci.customer_id,
        ci.invoice_number,
        ci.amount,
        ci.status,
        c.email,
        c.mobile,
        c.name
      FROM customer_invoices ci
      LEFT JOIN customers c ON c.id = ci.customer_id
      WHERE ci.id = $1
        AND ($2::int IS NULL OR ci.company_id = $2)
      LIMIT 1
      `,
      [invoiceId, companyId || null],
    );
    return res.rows[0] || null;
  }

  return null;
}

// ---------------------------------------------------------
// CREATE STRIPE CHECKOUT SESSION FOR INVOICE
// ---------------------------------------------------------
exports.createInvoicePayment = async (req, res) => {
  try {
    const {
      invoice_type,
      invoice_id,
      company_id,
      currency = "gbp",
      email: overrideEmail,
      mobile: overrideMobile,
    } = req.body;

    const normalizedType = String(invoice_type || "")
      .trim()
      .toLowerCase();
    const invoiceId = Number(invoice_id);
    const requestedCompanyId = company_id ? Number(company_id) : null;

    if (!["account", "customer"].includes(normalizedType)) {
      return res.status(400).json({
        status: false,
        message: "Valid invoice_type ('account' or 'customer') is required.",
      });
    }
    if (!invoiceId || Number.isNaN(invoiceId)) {
      return res.status(400).json({
        status: false,
        message: "Valid invoice_id is required.",
      });
    }

    const invoice = await fetchInvoiceForPayment(
      normalizedType,
      invoiceId,
      requestedCompanyId,
    );
    if (!invoice) {
      return res.status(404).json({
        status: false,
        message: "Invoice not found.",
      });
    }
    if (String(invoice.status || "").toLowerCase() === "paid") {
      return res.status(400).json({
        status: false,
        message: "Invoice is already paid.",
      });
    }

    const numericAmount = Number(invoice.amount);
    if (!numericAmount || Number.isNaN(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        status: false,
        message: "Invoice amount must be greater than 0.",
      });
    }

    const effectiveCompanyId = Number(invoice.company_id || requestedCompanyId);
    if (!effectiveCompanyId || Number.isNaN(effectiveCompanyId)) {
      return res.status(400).json({
        status: false,
        message:
          "Valid company_id is required to resolve Stripe configuration.",
      });
    }

    const config =
      await CompanyConfig.getStripeConfigByCompanyId(effectiveCompanyId);
    if (!config || !config.stripe_secret_key) {
      return res.status(404).json({
        status: false,
        message: "Stripe configuration not found for this company.",
      });
    }

    const stripe = getStripeInstance(config.stripe_secret_key);
    const contactEmail = (overrideEmail || invoice.email || "").trim();
    const contactMobile = (overrideMobile || invoice.mobile || "").trim();

    let stripeCustomerId = null;
    if (contactEmail) {
      const existingCustomers = await stripe.customers.list({
        email: contactEmail,
        limit: 1,
      });

      if (existingCustomers.data.length > 0) {
        stripeCustomerId = existingCustomers.data[0].id;
      } else {
        const customer = await stripe.customers.create({
          email: contactEmail,
          phone: contactMobile || undefined,
          name: invoice.name ? String(invoice.name).trim() : undefined,
          metadata: {
            company_id: String(effectiveCompanyId),
            invoice_type: normalizedType,
            invoice_id: String(invoice.id),
            invoice_number: String(invoice.invoice_number || ""),
          },
        });
        stripeCustomerId = customer.id;
      }
    }

    const unitAmount = Math.round(numericAmount * 100);
    const invoiceLabel = invoice.invoice_number || `#${invoice.id}`;

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      managed_payments: { enabled: false },
      allowed_payment_method_types: ["card"],
      customer: stripeCustomerId || undefined,
      customer_email:
        !stripeCustomerId && contactEmail ? contactEmail : undefined,
      line_items: [
        {
          price_data: {
            currency: String(currency).toLowerCase(),
            product_data: {
              name:
                normalizedType === "account"
                  ? `Account Invoice ${invoiceLabel}`
                  : `Customer Invoice ${invoiceLabel}`,
            },
            unit_amount: unitAmount,
          },
          quantity: 1,
        },
      ],
      payment_intent_data: {
        metadata: {
          company_id: String(effectiveCompanyId),
          invoice_type: normalizedType,
          invoice_id: String(invoice.id),
          invoice_number: String(invoice.invoice_number || ""),
        },
      },
      metadata: {
        company_id: String(effectiveCompanyId),
        invoice_type: normalizedType,
        invoice_id: String(invoice.id),
        invoice_number: String(invoice.invoice_number || ""),
      },
      success_url: "https://cabflow.co.uk/",
      cancel_url: "https://cabflow.co.uk/",
    });

    return res.status(200).json({
      status: true,
      url: session.url,
      checkout_session_id: session.id,
      stripe_customer_id: stripeCustomerId,
      payment_intent: session.payment_intent || null,
    });
  } catch (error) {
    console.error("Stripe createInvoicePayment error:", error);
    return res.status(500).json({
      status: false,
      message:
        error.message || "Failed to create Stripe invoice payment session.",
    });
  }
};

// ---------------------------------------------------------
// STRIPE INVOICE WEBHOOK (/webhook/stripe/invoice/:companyId)
// ---------------------------------------------------------
exports.handleInvoiceStripeWebhook = async (req, res) => {
  const companyId = Number(req.params.companyId);
  const signature = req.headers["stripe-signature"];

  if (!companyId || Number.isNaN(companyId)) {
    return res.status(400).json({
      status: false,
      message: "Invalid companyId in invoice webhook URL.",
    });
  }

  try {
    const config = await CompanyConfig.getStripeConfigByCompanyId(companyId);
    const webhookSecret =
      config?.invoice_endpoint_key?.trim() || config?.endpoint_key?.trim();

    if (!config || !config.stripe_secret_key || !webhookSecret) {
      return res.status(404).json({
        status: false,
        message:
          "Stripe secret key or invoice webhook signing secret missing for company.",
      });
    }

    const stripe = getStripeInstance(config.stripe_secret_key);

    let event;
    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        signature,
        webhookSecret,
      );
    } catch (err) {
      console.error(
        "Invoice webhook signature verification failed:",
        err.message,
      );
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    if (event.type === "checkout.session.completed") {
      const session = event.data.object;

      if (session.payment_status === "paid") {
        const invoiceType = String(session.metadata?.invoice_type || "")
          .trim()
          .toLowerCase();
        const invoiceId = Number(session.metadata?.invoice_id);
        const stripeCustomerId =
          typeof session.customer === "string"
            ? session.customer
            : session.customer?.id || null;
        const stripePaymentId =
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.id;

        if (invoiceId && !Number.isNaN(invoiceId)) {
          if (invoiceType === "account") {
            await AccountInvoiceModel.markInvoiceAsPaid({
              invoiceId,
              companyId,
              stripeCustomerId,
              stripePaymentId,
            });
          } else if (invoiceType === "customer") {
            await CustomerInvoiceModel.markInvoiceAsPaid({
              invoiceId,
              companyId,
              stripeCustomerId,
              stripePaymentId,
            });
          }
        }
      }
    }

    return res.status(200).json(
      {
        received: true
      }
    );
  } catch (error) {
    console.error("Stripe invoice webhook error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal invoice webhook error",
    });
  }
};
