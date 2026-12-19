// const db = require("../db");

// // ADD EMPLOYEE EXTENSION
// const addEmployeeExtension = async (
//   employee_id,
//   extension_number,
//   permanent_flag,
//   company_id,
// ) => {
//   const query = `
//     INSERT INTO employee_extensions (employee_id, extension_number, permanent_flag, company_id)
//     VALUES ($1, $2, $3, $4)
//     RETURNING id, employee_id, extension_number, permanent_flag
//   `;
//   const result = await db.query(query, [
//     employee_id,
//     extension_number,
//     permanent_flag,
//     company_id ?? 1,
//   ]);
//   const employee_query = `UPDATE employees
//     SET extension_number = $1
//     WHERE id = $2`;

//   await db.query(employee_query, [extension_number, employee_id]);
//   return result.rows[0];
// };

// // GET EMPLOYEE EXTENSION BY EMPLOYEE ID
// const getEmployeeExtensionById = async (employee_id) => {
//   const query = `
//     SELECT ee.id,ee.employee_id,ee.extension_number,ee.permanent_flag,
//       json_build_object('id', e.id, 'username', e.username) AS employee
//     FROM employee_extensions ee
//     LEFT JOIN employees e ON e.id = ee.employee_id
//     WHERE ee.employee_id = $1
//   `;
//   const result = await db.query(query, [employee_id]);
//   return result.rows;
// };

// // GET ALL EMPLOYEE EXTENSIONS
// const getAllEmployeeExtensions = async (company_id) => {
//   const query = `
//     SELECT ee.id,ee.employee_id,ee.extension_number,ee.permanent_flag,
//       json_build_object('id', e.id, 'username', e.username) AS employee
//     FROM employee_extensions ee
//     LEFT JOIN employees e ON e.id = ee.employee_id
//     WHERE ee.company_id = $1
//     ORDER BY ee.id DESC
//   `;
//   const result = await db.query(query, [company_id]);
//   return result.rows;
// };

// // UPDATE EMPLOYEE EXTENSION (partial update support)
// const updateEmployeeExtension = async (id, fields) => {
//   const setClauses = [];
//   const values = [];
//   let index = 1;

//   for (const key in fields) {
//     if (fields[key] !== undefined) {
//       // only include provided fields
//       setClauses.push(`${key} = $${index}`);
//       values.push(fields[key]);
//       index++;
//     }
//   }

//   if (setClauses.length === 0) return null; // nothing to update

//   const query = `
//     UPDATE employee_extensions
//     SET ${setClauses.join(", ")}
//     WHERE id = $${index}
//     RETURNING *
//   `;
//   values.push(id);

//   const result = await db.query(query, values);

//   const updatedRow = result.rows[0];

//   // ✅ OPTIONAL: sync with employees table
//   if (updatedRow && fields.extension_number !== undefined) {
//     await db.query(`UPDATE employees SET extension_number = $1 WHERE id = $2`, [
//       fields.extension_number,
//       updatedRow.employee_id,
//     ]);
//   }

//   return updatedRow;
// };

// // DELETE EMPLOYEE EXTENSION
// const deleteEmployeeExtension = async (id) => {
//   const query = `DELETE FROM employee_extensions WHERE id = $1 RETURNING *`;
//   const result = await db.query(query, [id]);

//   if (result.rows.length === 0) {
//     // agar delete ka record hi nahi mila
//     throw new Error("Employee extension not found");
//   }

//   // agar mila aur delete hogaya
//   return result.rows[0];
// };

// const getByEmployeeId = async (employee_id) => {
//   const q = `
//       SELECT ee.*,
//         json_build_object(
//           'id', e.id,
//           'username', e.username
//         ) AS employee
//       FROM employee_extensions ee
//       LEFT JOIN employees e ON e.id = ee.employee_id
//       WHERE ee.employee_id = $1
//     `;
//   const { rows } = await db.query(q, [employee_id]);
//   return rows;
// };
// module.exports = {
//   addEmployeeExtension,
//   getEmployeeExtensionById,
//   getAllEmployeeExtensions,
//   updateEmployeeExtension,
//   deleteEmployeeExtension,
//   getByEmployeeId,
// };

// =========================================================
// NEW CODE FOR EMPLOYEE EXTENSIONS MODEL WITH MULIPLE EXTENSIONS FOR SINGLE EMPLOYEE
// =========================================================

const db = require("../db");

// ADD SINGLE EMPLOYEE EXTENSION (Always inserts new row)
const addEmployeeExtension = async (
  employee_id,
  extension_number,
  permanent_flag = false,
  company_id = 3,
  setPrimary = false,
) => {
  // Optional: prevent duplicate extension for same employee
  const dupCheck = await db.query(
    `SELECT id FROM employee_extensions WHERE employee_id = $1 AND extension_number = $2`,
    [employee_id, extension_number],
  );
  if (dupCheck.rows.length > 0) {
    throw new Error(
      `Extension ${extension_number} is already assigned to this employee`,
    );
  }

  const query = `
    INSERT INTO employee_extensions (employee_id, extension_number, permanent_flag, company_id)
    VALUES ($1, $2, $3, $4)
    RETURNING id, employee_id, extension_number, permanent_flag, company_id
  `;
  const result = await db.query(query, [
    employee_id,
    extension_number,
    permanent_flag ?? false,
    company_id ?? 3,
  ]);

  // Sync primary extension on employees table only if requested or currently null
  if (setPrimary) {
    await db.query(`UPDATE employees SET extension_number = $1 WHERE id = $2`, [
      extension_number,
      employee_id,
    ]);
  } else {
    await db.query(
      `UPDATE employees
       SET extension_number = $1
       WHERE id = $2 AND (extension_number IS NULL OR extension_number = '')`,
      [extension_number, employee_id],
    );
  }

  return result.rows[0];
};

// ADD MULTIPLE EXTENSIONS FOR AN EMPLOYEE AT ONCE
const addMultipleEmployeeExtensions = async (
  employee_id,
  extensions = [],
  company_id = 3,
) => {
  const inserted = [];

  for (let i = 0; i < extensions.length; i++) {
    const ext = extensions[i];
    const extNumber =
      typeof ext === "string" || typeof ext === "number"
        ? String(ext)
        : ext.extension_number;
    const permFlag =
      typeof ext === "object" && ext !== null
        ? Boolean(ext.permanent_flag)
        : false;
    const isPrimary =
      typeof ext === "object" && ext !== null && ext.is_primary !== undefined
        ? Boolean(ext.is_primary)
        : i === 0;

    if (!extNumber) continue;

    const row = await addEmployeeExtension(
      employee_id,
      extNumber,
      permFlag,
      ext.company_id ?? company_id ?? 3,
      isPrimary,
    );
    inserted.push(row);
  }

  return inserted;
};

// GET EMPLOYEE EXTENSIONS BY EMPLOYEE ID
const getEmployeeExtensionById = async (employee_id) => {
  const query = `
    SELECT ee.id, ee.employee_id, ee.extension_number, ee.permanent_flag, ee.company_id,
      json_build_object('id', e.id, 'username', e.username) AS employee
    FROM employee_extensions ee
    LEFT JOIN employees e ON e.id = ee.employee_id
    WHERE ee.employee_id = $1
    ORDER BY ee.id ASC
  `;
  const result = await db.query(query, [employee_id]);
  return result.rows;
};

// GET ALL EMPLOYEE EXTENSIONS
const getAllEmployeeExtensions = async (company_id) => {
  const query = `
    SELECT ee.id, ee.employee_id, ee.extension_number, ee.permanent_flag, ee.company_id,
      json_build_object('id', e.id, 'username', e.username) AS employee
    FROM employee_extensions ee
    LEFT JOIN employees e ON e.id = ee.employee_id
    WHERE ee.company_id = $1
    ORDER BY ee.id DESC
  `;
  const result = await db.query(query, [company_id]);
  return result.rows;
};

// UPDATE SPECIFIC EXTENSION BY EXTENSION ID
const updateEmployeeExtension = async (id, fields) => {
  const allowedFields = ["extension_number", "permanent_flag", "company_id"];
  const setClauses = [];
  const values = [];
  let index = 1;

  for (const key of allowedFields) {
    if (fields[key] !== undefined) {
      setClauses.push(`${key} = $${index}`);
      values.push(fields[key]);
      index++;
    }
  }

  if (setClauses.length === 0) return null;

  const query = `
    UPDATE employee_extensions
    SET ${setClauses.join(", ")}
    WHERE id = $${index}
    RETURNING *
  `;
  values.push(id);

  const result = await db.query(query, values);
  const updatedRow = result.rows[0];
  if (!updatedRow) return null;

  // If primary/first extension was updated, keep employees.extension_number in sync
  if (fields.extension_number !== undefined) {
    const firstExt = await db.query(
      `SELECT extension_number FROM employee_extensions WHERE employee_id = $1 ORDER BY id ASC LIMIT 1`,
      [updatedRow.employee_id],
    );
    if (firstExt.rows[0]?.id === updatedRow.id || firstExt.rows.length === 1) {
      await db.query(
        `UPDATE employees SET extension_number = $1 WHERE id = $2`,
        [fields.extension_number, updatedRow.employee_id],
      );
    }
  }

  return updatedRow;
};

// DELETE SPECIFIC EXTENSION BY EXTENSION ID
const deleteEmployeeExtension = async (id) => {
  const query = `DELETE FROM employee_extensions WHERE id = $1 RETURNING *`;
  const result = await db.query(query, [id]);

  if (result.rows.length === 0) {
    throw new Error("Employee extension not found");
  }

  const deletedRow = result.rows[0];

  // Update employees.extension_number to next remaining extension (or null if none left)
  const nextExt = await db.query(
    `SELECT extension_number FROM employee_extensions WHERE employee_id = $1 ORDER BY id ASC LIMIT 1`,
    [deletedRow.employee_id],
  );
  await db.query(`UPDATE employees SET extension_number = $1 WHERE id = $2`, [
    nextExt.rows[0]?.extension_number || null,
    deletedRow.employee_id,
  ]);

  return deletedRow;
};

module.exports = {
  addEmployeeExtension,
  addMultipleEmployeeExtensions,
  getEmployeeExtensionById,
  getAllEmployeeExtensions,
  updateEmployeeExtension,
  deleteEmployeeExtension,
  getByEmployeeId: getEmployeeExtensionById,
};
