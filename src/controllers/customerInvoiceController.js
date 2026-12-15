const customerInvoiceModel = require("../models/customerInvoiceModel");
const pool = require("../db");

// UNIQUE CUSTOMER INVOICE NUMBER GENERATOR
async function genRef() {
  let ref;
  let exists = true;

  while (exists) {
    const digits = Math.floor(100000 + Math.random() * 900000).toString();
    ref = "CINV" + digits;

    const checkQuery = `SELECT invoice_number FROM customer_invoices WHERE invoice_number = $1 LIMIT 1`;
    const result = await pool.query(checkQuery, [ref]);

    if (result.rows.length === 0) exists = false;
  }
  return ref;
}

// ---------------------------------------------------------
// GET CUSTOMER INVOICE NUMBERS
// ---------------------------------------------------------
exports.customerInvoiceNumber = async (req, res) => {
  try {
    const invoice = await genRef();

    res.status(200).json({
      status: true,
      invoice_number: invoice,
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: error.message,
    });
  }
};

// ---------------------------------------------------------
// CREATE CUSTOMER INVOICE
// ---------------------------------------------------------
exports.createCustomerInvoice = async (req, res) => {
  try {
    console.log(
      "🚀 CREATE CUSTOMER INVOICE BODY:",
      JSON.stringify(req.body, null, 2),
    );
    const payload = {
      ...req.body,
      customer_invoice_lineitems:
        typeof req.body.customer_invoice_lineitems === "string"
          ? JSON.parse(req.body.customer_invoice_lineitems.trim())
          : req.body.customer_invoice_lineitems,
    };

    console.log("CREATE CUSTOMER INVOICE PAYLOAD: ", payload);

    const result = await customerInvoiceModel.createCustomerInvoice(payload);

    res.status(200).json({
      status: true,
      customer_invoice: result.customer_invoice,
      customer_invoice_lineitems: result.customer_invoice_lineitems,
    });
  } catch (error) {
    console.error("Error creating customer invoice:", error);
    res.status(500).json({
      status: false,
      message: error.message,
    });
  }
};

// ---------------------------------------------------------
// GET ALL CUSTOMER INVOICE
// ---------------------------------------------------------
exports.getAllCustomerInvoice = async (req, res) => {
  try {
    const {
      offset = 0,
      limit = 100,
      invoice_type,

      invoice_number,
      customer,
      invoice_date,
      invoice_due_date,
      status,
      amount,
      company_id,
    } = req.query;

    const invoices = await customerInvoiceModel.getAllCustomerInvoices(
      Number(offset),
      Number(limit),
      {
        invoice_type,
        invoice_number,
        customer,
        invoice_date,
        invoice_due_date,
        status,
        amount,
        company_id,
      },
    );

    res.json({
      status: true,
      count: invoices.length,
      customer_invoices: invoices,
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: error.message,
    });
  }
};

// ---------------------------------------------------------
// GET CUSTOMER INVOICE BY ID
// ---------------------------------------------------------
// exports.getByIdCustomerInvoice = async (req, res) => {
//   try {
//     const invoice = await customerInvoiceModel.getById(req.params.id);

//     if (!invoice) {
//       return res.status(404).json({
//         status: false,
//         message: "Invoice not found",
//       });
//     }

//     res.json({
//       status: true,
//       customer_invoice: invoice,
//     });
//   } catch (error) {
//     res.status(500).json({
//       status: false,
//       message: error.message,
//     });
//   }
// };

// ---------------------------------------------------------
// GET CUSTOMER INVOICE BY ID (WITH LINE ITEM SEARCH FILTERS)
// ---------------------------------------------------------
exports.getByIdCustomerInvoice = async (req, res) => {
  try {
    const {
      ref_number,
      datetime,
      pickup,
      dropoff,
      vehicle,
      journey_type,
      payment_type,
      fare,
      parking_charges,
      waiting_charges,
      extra_drop_charges,
      meet_and_greet,
      congestion_charges,
      total_charges,
    } = req.query;

    const invoice = await customerInvoiceModel.getById(req.params.id, {
      ref_number,
      datetime,
      pickup,
      dropoff,
      vehicle,
      journey_type,
      payment_type,
      fare,
      parking_charges,
      waiting_charges,
      extra_drop_charges,
      meet_and_greet,
      congestion_charges,
      total_charges,
    });

    if (!invoice) {
      return res.status(404).json({
        status: false,
        message: "Invoice not found",
      });
    }

    res.json({
      status: true,
      customer_invoice: invoice,
    });
  } catch (error) {
    console.error("Error fetching customer invoice by ID:", error);
    res.status(500).json({
      status: false,
      message: error.message,
    });
  }
};

// ---------------------------------------------------------
// PAY CUSTOMER INVOICE
// ---------------------------------------------------------
exports.payCustomerInvoice = async (req, res) => {
  try {
    const invoice = await customerInvoiceModel.payCustomerInvoice(
      req.params.id,
    );

    res.json({
      status: true,
      customer_invoice: invoice,
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: error.message,
    });
  }
};

// ---------------------------------------------------------
// UPDATE CUSTOMER INVOICE
// ---------------------------------------------------------
exports.updateCustomerInvoice = async (req, res) => {
  try {
    console.log(
      "🚀 UPDATE CUSTOMER INVOICE BODY:",
      JSON.stringify(req.body, null, 2),
    );
    const payload = {
      ...req.body,
      customer_invoice_lineitems:
        typeof req.body.customer_invoice_lineitems === "string"
          ? JSON.parse(req.body.customer_invoice_lineitems.trim())
          : req.body.customer_invoice_lineitems,
    };
    console.log("UPDATE CUSTOMER INVOICE PAYLOAD: ", payload);

    const result = await customerInvoiceModel.update(
      req.params.id,

      payload,
    );

    res.json({
      status: true,
      customer_invoice: result.customer_invoice,
      customer_invoice_lineitems: result.customer_invoice_lineitems,
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: error.message,
    });
  }
};

// ---------------------------------------------------------
// DELETE CUSTOMER INVOICE
// ---------------------------------------------------------
exports.removeCustomerInvoice = async (req, res) => {
  try {
    const invoice = await customerInvoiceModel.deleteCustomerInvoice(
      req.params.id,
    );

    res.json({
      status: true,
      customer_invoice: invoice,
    });
  } catch (error) {
    res.status(500).json({
      status: false,
      message: error.message,
    });
  }
};
