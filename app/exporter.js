function sanitizeSheetName(name){
  return String(name || 'Hoja').replace(/[\\/?*\[\]:]/g, '').slice(0, 31) || 'Hoja';
}

function getExportData(){
  const db = Storage.load();
  const sections = [
    ['Finanzas', db.finanzas || []],
    ['Ventas', db.ventas || []],
    ['Inventario', db.inventario || []],
    ['Movimientos', db.movimientos || []],
    ['Agenda', db.agenda || []]
  ];

  if(db.agenda_settings){
    sections.push(['Agenda Config', [db.agenda_settings]]);
  }

  const excelEdits = db.excel_edits || {};
  Object.keys(excelEdits).forEach(sheetName => {
    const sheet = excelEdits[sheetName] || {};
    const headers = Array.isArray(sheet.headers) ? sheet.headers : [];
    const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
    const mapped = rows.map(row => {
      const obj = {};
      headers.forEach((h, i) => obj[String(h || `Columna ${i+1}`)] = row?.[i] ?? '');
      return obj;
    });
    sections.push([`Excel ${sheetName}`, mapped]);
  });

  return sections;
}

function rowsToObjects(rows){
  const list = Array.isArray(rows) ? rows : [];
  return list.map(item => {
    if(item && typeof item === 'object' && !Array.isArray(item)) return item;
    return { valor: item ?? '' };
  });
}

function exportarExcel(){
  if(typeof XLSX === 'undefined'){
    alert('No se pudo cargar la librería de Excel.');
    return;
  }

  const wb = XLSX.utils.book_new();
  const sections = getExportData();
  let hasData = false;

  sections.forEach(([name, rows]) => {
    const objs = rowsToObjects(rows);
    const safeName = sanitizeSheetName(name);
    const ws = objs.length
      ? XLSX.utils.json_to_sheet(objs)
      : XLSX.utils.aoa_to_sheet([[`Sin datos en ${name}`]]);

    XLSX.utils.book_append_sheet(wb, ws, safeName);
    hasData = hasData || objs.length > 0;
  });

  if(!hasData && wb.SheetNames.length === 0){
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Sin datos']]), 'Datos');
  }

  const fecha = new Date().toISOString().slice(0,10);
  XLSX.writeFile(wb, `Centro-Danecalquin-Datos-${fecha}.xlsx`);
}

function addSectionToPdf(doc, title, rows, yStart){
  const pageHeight = doc.internal.pageSize.getHeight();
  let y = yStart;

  if(y > pageHeight - 40){
    doc.addPage();
    y = 20;
  }

  doc.setFontSize(13);
  doc.text(title, 14, y);
  y += 6;

  const objs = rowsToObjects(rows);
  if(!objs.length){
    doc.setFontSize(10);
    doc.text('Sin datos registrados.', 14, y);
    return y + 8;
  }

  const cols = Array.from(objs.reduce((acc, row) => {
    Object.keys(row || {}).forEach(k => acc.add(k));
    return acc;
  }, new Set()));

  const body = objs.map(row => cols.map(c => {
    const v = row?.[c];
    return v === null || v === undefined ? '' : String(v);
  }));

  doc.autoTable({
    startY: y,
    head: [cols],
    body,
    margin: { left: 14, right: 14 },
    styles: { fontSize: 8, cellPadding: 2, overflow: 'linebreak' },
    headStyles: { fillColor: [31, 41, 55] },
    theme: 'grid'
  });

  return doc.lastAutoTable.finalY + 8;
}

function exportarPDF(){
  if(!window.jspdf || !window.jspdf.jsPDF){
    alert('No se pudo cargar la librería de PDF.');
    return;
  }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const fecha = new Date();
  const sections = getExportData();

  doc.setFontSize(18);
  doc.text('Centro Danecalquin', 14, 16);
  doc.setFontSize(11);
  doc.text('Reporte exportado desde el sistema de gestión', 14, 23);
  doc.text(`Fecha: ${fecha.toLocaleDateString('es-CL')} ${fecha.toLocaleTimeString('es-CL')}`, 14, 29);

  let y = 38;
  sections.forEach(([title, rows], index) => {
    y = addSectionToPdf(doc, title, rows, y);
    if(index < sections.length - 1 && y > doc.internal.pageSize.getHeight() - 25){
      doc.addPage();
      y = 20;
    }
  });

  doc.save(`Centro-Danecalquin-Reporte-${fecha.toISOString().slice(0,10)}.pdf`);
}
