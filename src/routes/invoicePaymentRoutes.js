const express = require("express");
const router = express.Router();
const invoicePaymentController = require("../controllers/invoicePaymentController");

router.post("/pay", invoicePaymentController.createInvoicePayment);

module.exports = router;