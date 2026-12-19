// const EmployeeExtModel = require("../models/employeeExtensionsModel");

// module.exports = {
//   add: async (req, res) => {
//     try {
//       const { employee_id, extension_number, permanent_flag, company_id } =
//         req.body;

//       console.log(
//         "🚀 INCOMING EMPLOYEE EXTENSION ADD BODY:",
//         JSON.stringify(req.body, null, 2),
//       );

//       // 🔍 Check if extension already exists
//       const existing =
//         await EmployeeExtModel.getEmployeeExtensionById(employee_id);

//       let result;

//       if (existing.length > 0) {
//         // ✅ UPDATE EXISTING
//         result = await EmployeeExtModel.updateEmployeeExtension(
//           existing[0].id,
//           {
//             extension_number,
//             permanent_flag,
//           },
//         );
//       } else {
//         // ✅ CREATE NEW
//         result = await EmployeeExtModel.addEmployeeExtension(
//           employee_id,
//           extension_number,
//           permanent_flag,
//           company_id,
//         );
//       }

//       // 📦 Return latest data
//       const data = await EmployeeExtModel.getEmployeeExtensionById(employee_id);

//       res.json({
//         status: true,
//         employee_extensions: data,
//       });
//     } catch (error) {
//       res.status(500).json({ status: false, error: error.message });
//     }
//   },

//   // ➤ Get Extension by Employee ID
//   getById: async (req, res) => {
//     try {
//       const { id } = req.params;

//       const data = await EmployeeExtModel.getEmployeeExtensionById(id);

//       res.json({ status: true, employee_extensions: data });
//     } catch (error) {
//       res.status(500).json({ status: false, error: error.message });
//     }
//   },

//   // ➤ Get All Extensions
//   get: async (req, res) => {
//     try {
//       const { company_id } = req.query;
//       const data = await EmployeeExtModel.getAllEmployeeExtensions(company_id);
//       res.json({ status: true, employee_extensions: data });
//     } catch (error) {
//       res.status(500).json({ status: false, error: error.message });
//     }
//   },

//   // ➤ Update Extension
//   update: async (req, res) => {
//     try {
//       const { id } = req.params;

//       console.log(
//         "🚀 INCOMING EMPLOYEE EXTENSION UPDATE BODY:",
//         JSON.stringify(req.body, null, 2),
//       );

//       const updated = await EmployeeExtModel.updateEmployeeExtension(
//         id,
//         req.body, // pass req.body directly
//       );

//       if (!updated)
//         return res
//           .status(400)
//           .json({ status: false, message: "No fields provided to update" });

//       res.json({ status: true, employee_extension: updated });
//     } catch (error) {
//       res.status(500).json({ status: false, error: error.message });
//     }
//   },

//   // ➤ Delete Extension
//   delete: async (req, res) => {
//     try {
//       const { id } = req.params;

//       const removed = await EmployeeExtModel.deleteEmployeeExtension(id);

//       res.json({ status: true, deleted: removed });
//     } catch (error) {
//       res.status(500).json({ status: false, error: error.message });
//     }
//   },
//   upsert: async (req, res) => {
//     try {
//       const { employee_id, extension_number, permanent_flag } = req.body;

//       // Check if extension exists for this employee
//       const existing =
//         await EmployeeExtModel.getEmployeeExtensionById(employee_id);

//       let result;
//       if (existing.length > 0) {
//         // Update existing extension
//         result = await EmployeeExtModel.updateEmployeeExtension(
//           existing[0].id,
//           extension_number,
//           permanent_flag,
//         );
//       } else {
//         // Add new extension
//         result = await EmployeeExtModel.addEmployeeExtension(
//           employee_id,
//           extension_number,
//           permanent_flag,
//         );
//       }

//       // Return latest state
//       const data = await EmployeeExtModel.getEmployeeExtensionById(employee_id);

//       res.json({
//         status: true,
//         employee_extensions: data,
//       });
//     } catch (error) {
//       res.status(500).json({ status: false, error: error.message });
//     }
//   },
// };

// =========================================================
// NEW CODE FOR EMPLOYEE EXTENSIONS CONTROLLER WITH MULIPLE EXTENSIONS FOR SINGLE EMPLOYEE
// =========================================================

const EmployeeExtModel = require("../models/employeeExtensionsModel");

module.exports = {
  // Add one extension (appends new extension instead of overwriting)
  add: async (req, res) => {
    try {
      const { employee_id, extension_number, permanent_flag, company_id } =
        req.body;

      if (!employee_id || !extension_number) {
        return res.status(400).json({
          status: false,
          message: "employee_id and extension_number are required",
        });
      }

      const created = await EmployeeExtModel.addEmployeeExtension(
        employee_id,
        extension_number,
        permanent_flag,
        company_id,
      );

      const data = await EmployeeExtModel.getEmployeeExtensionById(employee_id);

      res.json({
        status: true,
        employee_extensions: data,
      });
    } catch (error) {
      res.status(500).json({ status: false, error: error.message });
    }
  },

  // Add multiple extensions at once for an employee
  addMultiple: async (req, res) => {
    try {
      const { employee_id, extensions, company_id } = req.body;

      if (
        !employee_id ||
        !Array.isArray(extensions) ||
        extensions.length === 0
      ) {
        return res.status(400).json({
          status: false,
          message: "employee_id and non-empty extensions array are required",
        });
      }

      const added = await EmployeeExtModel.addMultipleEmployeeExtensions(
        employee_id,
        extensions,
        company_id,
      );

      const data = await EmployeeExtModel.getEmployeeExtensionById(employee_id);

      res.json({
        status: true,
        added,
        employee_extensions: data,
      });
    } catch (error) {
      res.status(500).json({ status: false, error: error.message });
    }
  },

  // Get all extensions for an employee ID
  getById: async (req, res) => {
    try {
      const { id } = req.params;
      const data = await EmployeeExtModel.getEmployeeExtensionById(id);
      res.json({ status: true, employee_extensions: data });
    } catch (error) {
      res.status(500).json({ status: false, error: error.message });
    }
  },

  // Get all extensions by company_id
  get: async (req, res) => {
    try {
      const { company_id } = req.query;
      const data = await EmployeeExtModel.getAllEmployeeExtensions(company_id);
      res.json({ status: true, employee_extensions: data });
    } catch (error) {
      res.status(500).json({ status: false, error: error.message });
    }
  },

  // Update a specific extension row by its extension ID
  update: async (req, res) => {
    try {
      const { id } = req.params;
      const updated = await EmployeeExtModel.updateEmployeeExtension(
        id,
        req.body,
      );

      if (!updated) {
        return res.status(400).json({
          status: false,
          message: "No fields provided to update or extension not found",
        });
      }

      res.json({ status: true, employee_extension: updated });
    } catch (error) {
      res.status(500).json({ status: false, error: error.message });
    }
  },

  // Delete a specific extension row by its extension ID
  delete: async (req, res) => {
    try {
      const { id } = req.params;
      const removed = await EmployeeExtModel.deleteEmployeeExtension(id);
      res.json({ status: true, deleted: removed });
    } catch (error) {
      res.status(500).json({ status: false, error: error.message });
    }
  },
};
