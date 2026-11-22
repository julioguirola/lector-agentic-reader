import { Pool } from 'pg';
import ExcelJS from 'exceljs';
import { Document, Packer, Paragraph, Table, TableRow, TableCell, WidthType, AlignmentType, HeadingLevel } from 'docx';
import { faker } from '@faker-js/faker';
import * as fs from 'fs';
import * as path from 'path';

const OUT = path.join(process.cwd(), 'docs-prueba');
fs.mkdirSync(OUT, { recursive: true });

const pool = new Pool({
  host: 'localhost',
  port: 5433,
  user: 'erp',
  password: 'erp123',
  database: 'erp_db',
});

const Q = (sql, params = []) => pool.query(sql, params);

const pick = (arr) => arr[faker.number.int({ min: 0, max: arr.length - 1 })];
const bool = () => Math.random() < 0.5;
const rInt = (min, max) => faker.number.int({ min, max });
const rDec = (min, max) => Number(faker.number.int({ min, max }).toFixed(2));

async function toArray(sql, params = []) {
  const r = await Q(sql, params);
  return r.rows;
}

async function writeXlsx(filePath, sheetName, columns, rows) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  sheet.columns = columns;
  sheet.addRows(rows);
  await workbook.xlsx.writeFile(filePath);
  console.log('Escrito:', filePath);
}

async function writeDocx(filePath, title, sections) {
  // sections: array of { type: 'h1'|'h2'|'p'|'table', ... }
  const children = [];
  for (const s of sections) {
    if (s.type === 'h1') {
      children.push(new Paragraph({ text: s.text, heading: HeadingLevel.TITLE }));
    } else if (s.type === 'h2') {
      children.push(new Paragraph({ text: s.text, heading: HeadingLevel.HEADING_1 }));
    } else if (typeDocx(s) === 'p') {
      children.push(new Paragraph({ text: s.text, alignment: AlignmentType.JUSTIFY }));
    } else if (s.type === 'table') {
      children.push(buildTable(s));
    }
  }
  const doc = new Document({ sections: [{ children }] });
  const buf = await Packer.toBuffer(doc);
  fs.writeFileSync(filePath, buf);
  console.log('Escrito:', filePath);
}

function typeDocx(s) { return s.type; }

function buildTable(s) {
  // Fila de encabezados
  const headerRow = new TableRow({
    children: s.headers.map((h, j) =>
      new TableCell({
        children: [new Paragraph({ text: h, bold: true })],
        width: { size: s.widths ? (s.widths[j] || 100) : 100, type: WidthType.PERCENTAGE },
      })
    ),
  });

  // Filas de datos - usar Object.values para respetar el orden de las claves
  const dataRows = s.data.map((row) =>
    new TableRow({
      children: Object.values(row).map((val, j) =>
        new TableCell({
          children: [new Paragraph({ text: String(val ?? ''), bold: false })],
          width: { size: s.widths ? (s.widths[j] || 100) : 100, type: WidthType.PERCENTAGE },
        })
      ),
    })
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headerRow, ...dataRows],
  });
}

async function main() {
  console.log('Generando documentos en', OUT);

  // ================================================================
  // CONSULTAS A LA BASE DE DATOS
  // ================================================================
  const companies = await toArray(`SELECT id, legal_name, trade_name, tax_id, email, phone, city_id, country_id FROM companies ORDER BY id`);
  const partners = await toArray(`SELECT id, code, legal_name, trade_name, tax_id, is_customer, is_supplier, email, phone FROM partners ORDER BY id`);
  const customers = await toArray(`SELECT id, code, legal_name, trade_name, tax_id, email, phone FROM partners WHERE is_customer = true ORDER BY id`);
  const suppliers = await toArray(`SELECT id, code, legal_name, trade_name, tax_id, email, phone FROM partners WHERE is_supplier = true ORDER BY id`);
  const products = await toArray(`SELECT id, sku, NAME, description, standard_cost, list_price, is_sellable, is_purchasable FROM products ORDER BY id`);
  const warehouses = await toArray(`SELECT id, code, NAME, address FROM warehouses ORDER BY id`);
  const stock = await toArray(`SELECT p.sku, p.NAME, w.NAME AS warehouse, sl.quantity, sl.reserved_quantity FROM stock_levels sl JOIN products p ON p.id=sl.product_id JOIN warehouses w ON w.id=sl.warehouse_id ORDER BY p.sku, w.code`);
  const sales = await toArray(`SELECT so.order_number, so.order_date, so.status, so.total, p.legal_name AS customer FROM sales_orders so JOIN partners p ON p.id=so.customer_id ORDER BY so.order_date DESC LIMIT 30`);
  const invoices = await toArray(`SELECT i.invoice_number, i.invoice_date, i.status, i.total, i.amount_due, p.legal_name AS partner FROM invoices i JOIN partners p ON p.id=i.partner_id ORDER BY i.invoice_date DESC LIMIT 30`);

  // ================================================================
  // DOCUMENTOS CON INFORMACION PRESENTE EN LA BD
  // ================================================================

  // 1) Clientes de la BD -> Excel
  await writeXlsx(
    path.join(OUT, 'reporte_clientes_bd.xlsx'),
    'Clientes (BD)',
    [
      { header: 'Código', key: 'code', width: 12 },
      { header: 'Nombre legal', key: 'legal_name', width: 30 },
      { header: 'Nombre comercial', key: 'trade_name', width: 30 },
      { header: 'NIT / ID fiscal', key: 'tax_id', width: 18 },
      { header: 'Email', key: 'email', width: 30 },
      { header: 'Teléfono', key: 'phone', width: 18 },
    ],
    customers.map(c => ({ code: c.code, legal_name: c.legal_name, trade_name: c.trade_name, tax_id: c.tax_id, email: c.email, phone: c.phone }))
  );

  // 2) Proveedores de la BD -> Excel
  await writeXlsx(
    path.join(OUT, 'reporte_proveedores_bd.xlsx'),
    'Proveedores (BD)',
    [
      { header: 'Código', key: 'code', width: 12 },
      { header: 'Nombre legal', key: 'legal_name', width: 30 },
      { header: 'NIT / ID fiscal', key: 'tax_id', width: 18 },
      { header: 'Email', key: 'email', width: 30 },
      { header: 'Teléfono', key: 'phone', width: 18 },
    ],
    suppliers.map(s => ({ code: s.code, legal_name: s.legal_name, tax_id: s.tax_id, email: s.email, phone: s.phone }))
  );

  // 3) Productos de la BD -> Excel
  await writeXlsx(
    path.join(OUT, 'reporte_productos_bd.xlsx'),
    'Productos (BD)',
    [
      { header: 'SKU', key: 'sku', width: 15 },
      { header: 'Nombre', key: 'NAME', width: 35 },
      { header: 'Descripción', key: 'description', width: 50 },
      { header: 'Costo estándar', key: 'standard_cost', width: 16 },
      { header: 'Precio lista', key: 'list_price', width: 16 },
      { header: 'Vendible', key: 'is_sellable', width: 10 },
      { header: 'Comprable', key: 'is_purchasable', width: 12 },
    ],
    products.map(p => ({ sku: p.sku, NAME: p.NAME, description: p.description, standard_cost: p.standard_cost, list_price: p.list_price, is_sellable: p.is_sellable, is_purchasable: p.is_purchasable }))
  );

  // 4) Inventario de la BD -> Excel
  await writeXlsx(
    path.join(OUT, 'reporte_inventario_bd.xlsx'),
    'Inventario (BD)',
    [
      { header: 'SKU', key: 'sku', width: 15 },
      { header: 'Producto', key: 'NAME', width: 35 },
      { header: 'Almacén', key: 'warehouse', width: 25 },
      { header: 'Cantidad', key: 'quantity', width: 12 },
      { header: 'Reservado', key: 'reserved_quantity', width: 12 },
    ],
    stock
  );

  // 5) Ventas de la BD -> DOCX
  await writeDocx(
    path.join(OUT, 'reporte_ventas_bd.docx'),
    'Reporte de Ventas (BD)',
    [
      { type: 'h1', text: 'Reporte de Ventas - Datos de la Base de Datos ERP' },
      { type: 'p', text: 'A continuación se listan las órdenes de venta registradas en la base de datos del ERP.' },
      { type: 'table', headers: ['Número de orden', 'Fecha', 'Estado', 'Total', 'Cliente'], widths: [20, 18, 14, 16, 32], data: sales },
    ]
  );

  // 6) Facturas de la BD -> DOCX
  await writeDocx(
    path.join(OUT, 'reporte_facturas_bd.docx'),
    'Reporte de Facturas (BD)',
    [
      { type: 'h1', text: 'Reporte de Facturas - Datos de la Base de Datos ERP' },
      { type: 'p', text: 'Listado de facturas emitidas con su estado y saldo pendiente.' },
      { type: 'table', headers: ['Número de factura', 'Fecha', 'Estado', 'Total', 'Saldo pendiente', 'Cliente / Proveedor'], widths: [22, 16, 14, 16, 18, 34], data: invoices },
    ]
  );

  console.log('Documentos con datos de la BD generados.');

  // ================================================================
  // DOCUMENTOS CON INFORMACION NO PRESENTE EN LA BD (ficticios, externos)
  // ================================================================

  // 7) Presupuesto de proyecto 2027 (no esta en la BD) -> Excel
  const presupuesto = [];
  for (let i = 1; i <= 12; i++) {
    presupuesto.push({
      mes: new Date(2027, i - 1, 1).toLocaleString('es-ES', { month: 'long' }),
      concepto: faker.lorem.words(3),
      categoria: pick(['Honorarios', 'Licencias de software', 'Infraestructura', 'Capacitación', 'Viajes', 'Mercadeo']),
      estimado: faker.number.int({ min: 2000, max: 15000 }),
      ejecutado: faker.number.int({ min: 0, max: 12000 }),
    });
  }
  await writeXlsx(
    path.join(OUT, 'presupuesto_proyecto_2027.xlsx'),
    'Presupuesto 2027 (ficticio)',
    [
      { header: 'Mes', key: 'mes', width: 18 },
      { header: 'Concepto', key: 'concepto', width: 40 },
      { header: 'Categoría', key: 'categoria', width: 24 },
      { header: 'Valor estimado', key: 'estimado', width: 18 },
      { header: 'Valor ejecutado', key: 'ejecutado', width: 18 },
    ],
    presupuesto
  );

  // 8) Contactos de proveedores externos (no estan en la BD) -> Excel
  const extSuppliers = [];
  for (let i = 1; i <= 10; i++) {
    extSuppliers.push({
      proveedor: faker.company.name(),
      pais: faker.location.country(),
      ciudad: faker.location.city(),
      contacto: faker.person.fullName(),
      cargo: faker.person.jobTitle(),
      email: faker.internet.email(),
      telefono: faker.phone.number(),
      categoria: pick(['Materia prima', 'Empaque', 'Transporte', 'Servicios', 'Tecnología']),
      calificacion: faker.number.int({ min: 1, max: 5 }),
    });
  }
  await writeXlsx(
    path.join(OUT, 'contactos_proveedores_externos.xlsx'),
    'Proveedores externos (ficticio)',
    [
      { header: 'Proveedor', key: 'proveedor', width: 30 },
      { header: 'País', key: 'pais', width: 18 },
      { header: 'Ciudad', key: 'ciudad', width: 18 },
      { header: 'Contacto', key: 'contacto', width: 25 },
      { header: 'Cargo', key: 'cargo', width: 22 },
      { header: 'Email', key: 'email', width: 30 },
      { header: 'Teléfono', key: 'telefono', width: 18 },
      { header: 'Categoría', key: 'categoria', width: 20 },
      { header: 'Calificación (1-5)', key: 'calificacion', width: 18 },
    ],
    extSuppliers
  );

  // 9) Plan de expansión internacional (no esta en la BD) -> DOCX
  await writeDocx(
    path.join(OUT, 'plan_expansion_internacional.docx'),
    'Plan de Expansión Internacional',
    [
      { type: 'h1', text: 'Plan de Expansión Internacional 2027-2028' },
      { type: 'h2', text: '1. Resumen ejecutivo' },
      { type: 'p', text: faker.lorem.paragraphs(3) },
      { type: 'h2', text: '2. Mercados objetivo' },
      { type: 'p', text: 'Se propone iniciar operaciones en los siguientes mercados, los cuales no figuran en la base de datos operativa del ERP:' },
      { type: 'table', headers: ['País', 'Ciudad', 'Modalidad', 'Inversión inicial (USD)', 'Fecha estimada de entrada'], widths: [22, 20, 22, 22, 24], data: [
        { país: 'Colombia', ciudad: 'Bogotá', modalidad: 'Oficina comercial', inversión: 120000, fecha: 'Marzo 2027' },
        { país: 'Perú', ciudad: 'Lima', modalidad: 'Alianza estratégica', inversión: 85000, fecha: 'Junio 2027' },
        { país: 'Chile', ciudad: 'Santiago', modalidad: 'Distribuidor', inversión: 60000, fecha: 'Agosto 2027' },
        { país: 'República Dominicana', ciudad: 'Santo Domingo', modalidad: 'Filial', inversión: 150000, fecha: 'Noviembre 2027' },
      ] },
      { type: 'h2', text: '3. Cronograma de implementación' },
      { type: 'p', text: faker.lorem.paragraphs(2) },
      { type: 'p', text: 'Nota: Este plan es un documento de planeación ficticio y no contiene datos de la base de datos del ERP.' },
    ]
  );

  // 10) Catalogo de productos nuevos (no esta en la BD) -> DOCX
  const nuevos = [];
  for (let i = 1; i <= 8; i++) {
    nuevos.push({
      sku: 'NEW' + faker.string.alphanumeric(5).toUpperCase(),
      nombre: faker.commerce.productName(),
      descripcion: faker.commerce.productDescription(),
      precio: faker.number.int({ min: 1000, max: 50000 }),
      categoria: pick(['Tecnología', 'Hogar', 'Deporte', 'Moda', 'Salud']),
    });
  }
  const tablaProductos = {
    type: 'table',
    headers: ['SKU', 'Nombre del producto', 'Descripción', 'Precio sugerido', 'Categoría'],
    widths: [16, 30, 40, 18, 20],
    data: nuevos.map(n => ({ ...n, precio: '$' + n.precio })),
  };
  await writeDocx(
    path.join(OUT, 'catalogo_productos_nuevos.docx'),
    'Catálogo de Productos Nuevos',
    [
      { type: 'h1', text: 'Catálogo de Productos Nuevos - Propuesta' },
      { type: 'p', text: 'Los productos que se presentan a continuación son propuestas de lanzamiento. No están registrados en la base de datos del ERP.' },
      tablaProductos,
      { type: 'p', text: faker.lorem.paragraph() },
      { type: 'p', text: 'Documento generado con información ficticia, ajeno a la base de datos operativa.' },
    ]
  );

  // ================================================================
  // DOCUMENTOS ADICIONALES - SOLO INFORMACION FICTICIA (NO EN LA BD)
  // ================================================================

  // 11) Candidatos a empleo (ficticio) -> XLSX
  const candidatos = [];
  for (let i = 1; i <= 15; i++) {
    candidatos.push({
      nombre: faker.person.fullName(),
      email: faker.internet.email(),
      telefono: faker.phone.number(),
      puesto: pick(['Desarrollador', 'Diseñador', 'Analista', 'Gerente', 'Contador', 'Vendedor']),
      experiencia_anios: rInt(1, 15),
      salario_esperado: rDec(1500, 8000),
      disponible: bool() ? 'Sí' : 'No',
      fecha_aplicacion: faker.date.past().toISOString().slice(0, 10),
    });
  }
  await writeXlsx(
    path.join(OUT, 'candidatos_empleo.xlsx'),
    'Candidatos (ficticio)',
    [
      { header: 'Nombre', key: 'nombre', width: 30 },
      { header: 'Email', key: 'email', width: 35 },
      { header: 'Teléfono', key: 'telefono', width: 20 },
      { header: 'Puesto', key: 'puesto', width: 20 },
      { header: 'Años de experiencia', key: 'experiencia_anios', width: 22 },
      { header: 'Salario esperado', key: 'salario_esperado', width: 20 },
      { header: 'Disponible', key: 'disponible', width: 12 },
      { header: 'Fecha aplicación', key: 'fecha_aplicacion', width: 20 },
    ],
    candidatos
  );

  // 12) Gastos de viaje corporativos (ficticio) -> XLSX
  const viajes = [];
  for (let i = 1; i <= 12; i++) {
    viajes.push({
      empleado: faker.person.fullName(),
      destino: faker.location.city(),
      pais: faker.location.country(),
      fecha_salida: faker.date.future().toISOString().slice(0, 10),
      fecha_regreso: faker.date.future().toISOString().slice(0, 10),
      transporte: pick(['Avión', 'Tren', 'Autobús', 'Coche']),
      costo_transporte: rDec(100, 1200),
      costo_hospedaje: rDec(50, 300),
      costo_comidas: rDec(30, 150),
      total: rDec(500, 2000),
    });
  }
  await writeXlsx(
    path.join(OUT, 'gastos_viaje.xlsx'),
    'Viajes (ficticio)',
    [
      { header: 'Empleado', key: 'empleado', width: 30 },
      { header: 'Destino', key: 'destino', width: 20 },
      { header: 'País', key: 'pais', width: 20 },
      { header: 'Fecha salida', key: 'fecha_salida', width: 18 },
      { header: 'Fecha regreso', key: 'fecha_regreso', width: 18 },
      { header: 'Transporte', key: 'transporte', width: 15 },
      { header: 'Costo transporte', key: 'costo_transporte', width: 20 },
      { header: 'Costo hospedaje', key: 'costo_hospedaje', width: 20 },
      { header: 'Costo comidas', key: 'costo_comidas', width: 18 },
      { header: 'Total', key: 'total', width: 15 },
    ],
    viajes
  );

  // 13) Equipo de oficina (ficticio) -> XLSX
  const equipo = [];
  for (let i = 1; i <= 20; i++) {
    equipo.push({
      item: pick(['Laptop', 'Monitor', 'Teclado', 'Mouse', 'Impresora', 'Router', 'Teléfono', 'Móvil']),
      marca: pick(['Dell', 'HP', 'Lenovo', 'Apple', 'Samsung', 'LG', 'Canon', 'Cisco']),
      modelo: faker.string.alphanumeric(8),
      numero_serie: faker.string.alphanumeric(12),
      fecha_compra: faker.date.past().toISOString().slice(0, 10),
      costo: rDec(50, 3000),
      estado: pick(['Nuevo', 'Bueno', 'Regular', 'Dañado']),
      ubicacion: pick(['Oficina principal', 'Sucursal Norte', 'Sucursal Sur', 'Bodega']),
    });
  }
  await writeXlsx(
    path.join(OUT, 'equipo_oficina.xlsx'),
    'Equipo (ficticio)',
    [
      { header: 'Item', key: 'item', width: 20 },
      { header: 'Marca', key: 'marca', width: 20 },
      { header: 'Modelo', key: 'modelo', width: 20 },
      { header: 'Número de serie', key: 'numero_serie', width: 22 },
      { header: 'Fecha compra', key: 'fecha_compra', width: 18 },
      { header: 'Costo', key: 'costo', width: 15 },
      { header: 'Estado', key: 'estado', width: 15 },
      { header: 'Ubicación', key: 'ubicacion', width: 22 },
    ],
    equipo
  );

  // 14) Manual de procedimientos (ficticio) -> DOCX
  const procedimientos = [];
  for (let i = 1; i <= 6; i++) {
    procedimientos.push({
      paso: i,
      titulo: faker.lorem.words(4),
      descripcion: faker.lorem.paragraphs(2),
      responsable: pick(['Gerente de Operaciones', 'Jefe de Almacén', 'Contador', 'Supervisor de Ventas']),
      tiempo_estimado: pick(['15 min', '30 min', '1 hora', '2 horas', '4 horas']),
    });
  }
  const tablaProcedimientos = {
    type: 'table',
    headers: ['Paso', 'Título', 'Descripción', 'Responsable', 'Tiempo estimado'],
    widths: [8, 25, 45, 22, 20],
    data: procedimientos.map(p => ({ ...p, descripcion: p.descripcion.split('. ').slice(0, 2).join('. ') + '.' })),
  };
  const tablaProcedimientosRow = {
    type: 'table',
    headers: tablaProcedimientos.headers,
    widths: tablaProcedimientos.widths,
    data: tablaProcedimientos.data,
  };
  const docManual = new Document({
    sections: [{
      children: [
        new Paragraph({ text: 'Manual de Procedimientos Internos', heading: HeadingLevel.TITLE }),
        new Paragraph({ text: 'Este documento describe los procedimientos operativos estándar de la empresa. Toda la información es ficticia y no proviene de la base de datos del ERP.', alignment: AlignmentType.JUSTIFY }),
        new Paragraph({ text: 'Procedimientos', heading: HeadingLevel.HEADING_1 }),
        buildTable(tablaProcedimientosRow),
        new Paragraph({ text: 'Nota: Este es un documento de referencia interno generado con datos ficticios.', alignment: AlignmentType.JUSTIFY }),
      ],
    }],
  });
  const bufManual = await Packer.toBuffer(docManual);
  fs.writeFileSync(path.join(OUT, 'manual_procedimientos.docx'), bufManual);
  console.log('Escrito:', path.join(OUT, 'manual_procedimientos.docx'));

  // 15) Plan de marketing trimestral (ficticio) -> DOCX
  const campañas = [];
  for (let i = 1; i <= 4; i++) {
    campañas.push({
      campaña: faker.company.catchPhrase(),
      canal: pick(['Redes sociales', 'Email marketing', 'Google Ads', 'LinkedIn', 'Radio', 'TV']),
      público_objetivo: pick(['Jóvenes 18-25', 'Profesionales 25-40', 'Empresas B2B', 'Hogares', 'Estudiantes']),
      presupuesto: rDec(2000, 25000),
      fecha_inicio: faker.date.future().toISOString().slice(0, 10),
      fecha_fin: faker.date.future().toISOString().slice(0, 10),
      objetivo: pick(['Aumentar ventas', 'Conocimiento de marca', 'Captación de leads', 'Retención de clientes']),
    });
  }
  const tablaCampañas = {
    type: 'table',
    headers: ['Campaña', 'Canal', 'Público objetivo', 'Presupuesto', 'Fecha inicio', 'Fecha fin', 'Objetivo'],
    widths: [22, 20, 20, 18, 16, 16, 22],
    data: campañas,
  };
  const tablaCampañasRow = {
    type: 'table',
    headers: tablaCampañas.headers,
    widths: tablaCampañas.widths,
    data: tablaCampañas.data,
  };
  const docMarketing = new Document({
    sections: [{
      children: [
        new Paragraph({ text: 'Plan de Marketing Trimestral', heading: HeadingLevel.TITLE }),
        new Paragraph({ text: 'Plan de actividades de marketing para el próximo trimestre. Toda la información es ficticia y no está registrada en la base de datos del ERP.', alignment: AlignmentType.JUSTIFY }),
        buildTable(tablaCampañasRow),
        new Paragraph({ text: 'Este plan es una propuesta de planificación y no contiene datos operativos reales.', alignment: AlignmentType.JUSTIFY }),
      ],
    }],
  });
  const bufMarketing = await Packer.toBuffer(docMarketing);
  fs.writeFileSync(path.join(OUT, 'plan_marketing.docx'), bufMarketing);
  console.log('Escrito:', path.join(OUT, 'plan_marketing.docx'));

  // 16) Directorio de contactos de emergencia (ficticio) -> DOCX
  const contactos = [];
  for (let i = 1; i <= 10; i++) {
    contactos.push({
      departamento: pick(['TI', 'Mantenimiento', 'Seguridad', 'Recursos Humanos', 'Finanzas', 'Operaciones']),
      nombre: faker.person.fullName(),
      cargo: pick(['Responsable', 'Coordinador', 'Supervisor', 'Jefe']),
      telefono: faker.phone.number(),
      email: faker.internet.email(),
      extension: rInt(100, 999),
      disponible_24h: bool() ? 'Sí' : 'No',
    });
  }
  const tablaContactos = {
    type: 'table',
    headers: ['Departamento', 'Nombre', 'Cargo', 'Teléfono', 'Email', 'Extensión', 'Disponible 24h'],
    widths: [22, 25, 20, 20, 30, 15, 20],
    data: contactos,
  };
  const tablaContactosRow = {
    type: 'table',
    headers: tablaContactos.headers,
    widths: tablaContactos.widths,
    data: tablaContactos.data,
  };
  const docContactos = new Document({
    sections: [{
      children: [
        new Paragraph({ text: 'Directorio de Contactos de Emergencia', heading: HeadingLevel.TITLE }),
        new Paragraph({ text: 'Lista de contactos para situaciones de emergencia. Toda la información es ficticia y no proviene de la base de datos del ERP.', alignment: AlignmentType.JUSTIFY }),
        buildTable(tablaContactosRow),
        new Paragraph({ text: 'Documento generado con información ficticia para fines de prueba.', alignment: AlignmentType.JUSTIFY }),
      ],
    }],
  });
  const bufContactos = await Packer.toBuffer(docContactos);
  fs.writeFileSync(path.join(OUT, 'directorio_emergencia.docx'), bufContactos);
  console.log('Escrito:', path.join(OUT, 'directorio_emergencia.docx'));

  console.log('Documentos con datos ficticios (no en la BD) generados.');
  await pool.end();
}

main().catch((e) => { console.error(e); process.exit(1); });
