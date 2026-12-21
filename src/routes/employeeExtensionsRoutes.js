const express = require("express");
const router = express.Router();

const EmployeeExtCtrl = require("../controllers/employeeExtensionsController");

router.post("/add", EmployeeExtCtrl.add);
router.post("/add-multiple", EmployeeExtCtrl.addMultiple);
router.get("/employee-extensions/:id", EmployeeExtCtrl.getById);
router.get("/get", EmployeeExtCtrl.get);
router.post("/edit/:id", EmployeeExtCtrl.update);
router.delete("/delete/:id", EmployeeExtCtrl.delete);

module.exports = router;