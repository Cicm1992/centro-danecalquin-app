async function mostrarExcel(){
  const mount = document.getElementById("contenido");
  mount.innerHTML = "";

  const card = el("div",{class:"card card-tight"});
  card.appendChild(el("div",{html:`<h2 style="margin:0 0 6px 0">Excel (vista + edición local)</h2>
  <div class="small">Puedes subir un archivo Excel (.xlsx/.xls) para verlo aquí, editar la copia local dentro de la app y también eliminarlo cuando quieras. La edición local no modifica el archivo original en tu computador.</div>`}));

  const toolbar = el("div",{class:"toolbar"});
  const select = el("select",{class:"input input-flex"});
  const btnUpload = el("button",{class:"btn primary"},["Subir Excel"]);
  const btnDeleteExcel = el("button",{class:"btn danger-soft"},["Eliminar Excel cargado"]);
  const btnClearView = el("button",{class:"btn danger-soft"},["Vaciar Excel (vista)"]);
  const btnReset = el("button",{class:"btn"},["Restaurar hoja"]);
  const excelFile = el("input",{type:"file",accept:".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel",hidden:"true"});
  toolbar.append(select, btnUpload, btnDeleteExcel, btnClearView, btnReset, excelFile);
  card.appendChild(toolbar);

  const status = el("div",{class:"small",id:"excelStatus"},["Cargando hojas..."]);
  card.appendChild(status);

  const tableMount = el("div");
  card.appendChild(tableMount);
  mount.appendChild(card);

  async function loadBuiltinSnapshot(){
    return await fetch("data/excel_snapshot.json").then(r=>r.json());
  }

  function getActiveSource(db){
    if(db.excel_uploaded_snapshot?.sheets && Object.keys(db.excel_uploaded_snapshot.sheets).length){
      return {
        source: "upload",
        label: `Excel cargado: ${db.excel_uploaded_name || "archivo subido"}`,
        snap: db.excel_uploaded_snapshot
      };
    }
    return null;
  }

  function normalizeSnapshotFromWorkbook(workbook){
    const sheets = {};
    for(const name of workbook.SheetNames){
      const ws = workbook.Sheets[name];
      const rows = XLSX.utils.sheet_to_json(ws, {header:1, defval:"", blankrows:false});
      if(!rows.length) continue;
      const headers = (rows[0] || []).map(v => String(v ?? ""));
      const dataRows = rows.slice(1).map(r => {
        const row = Array.isArray(r) ? [...r] : [];
        while(row.length < headers.length) row.push("");
        return row.slice(0, headers.length).map(v => String(v ?? ""));
      });
      sheets[name] = { headers, rows: dataRows };
    }
    return { sheets };
  }

  function readExcelFile(file){
    return new Promise((resolve, reject)=>{
      const reader = new FileReader();
      reader.onload = (e)=>{
        try{
          const data = new Uint8Array(e.target.result);
          const wb = XLSX.read(data, {type:"array"});
          resolve(normalizeSnapshotFromWorkbook(wb));
        }catch(err){
          reject(err);
        }
      };
      reader.onerror = ()=> reject(new Error("No se pudo leer el archivo Excel."));
      reader.readAsArrayBuffer(file);
    });
  }

  function clearSelect(){
    select.innerHTML = "";
  }

  function fillSelect(sheets, preferred){
    clearSelect();
    sheets.forEach(s=>{
      const opt = document.createElement("option");
      opt.value = s;
      opt.textContent = s;
      select.appendChild(opt);
    });
    if(preferred && sheets.includes(preferred)) select.value = preferred;
    else select.value = sheets[0] || "";
  }

  function getEmptyBuiltinSnapshot(){
    return { sheets: {} };
  }

  function getCurrentSnapshot(){
    const db = Storage.load();
    const active = getActiveSource(db);
    if(active) return active.snap;
    return db.excel_builtin_cleared ? getEmptyBuiltinSnapshot() : currentBuiltinSnap;
  }

  function getCurrentSourceLabel(){
    const db = Storage.load();
    const active = getActiveSource(db);
    if(active) return active.label;
    return db.excel_builtin_cleared ? "Excel base eliminado de la vista" : "Excel base incluido en la app";
  }

  function loadSheet(name){
    const db = Storage.load();
    const active = getActiveSource(db);
    const edits = active ? db.excel_uploaded_edits?.[name] : db.excel_edits?.[name];
    if(edits) return edits;
    const snap = getCurrentSnapshot();
    return snap?.sheets?.[name];
  }

  function saveSheet(name, sheetData){
    const db = Storage.load();
    const active = getActiveSource(db);
    const key = active ? "excel_uploaded_edits" : "excel_edits";
    db[key] = db[key] || {};
    db[key][name] = sheetData;
    Storage.save(db);
    SaveStatus.dirty();
  }

  function getAvailableSheets(){
    return Object.keys(getCurrentSnapshot()?.sheets || {});
  }

  function refreshStatus(){
    const sheetCount = getAvailableSheets().length;
    status.innerHTML = `<b>Origen:</b> ${getCurrentSourceLabel()} · <b>Hojas:</b> ${sheetCount}`;
  }

  function renderSheet(name){
    const data = loadSheet(name);
    if(!data){
      tableMount.innerHTML="<div class='small'>No hay datos disponibles. Sube un archivo Excel para verlo aquí.</div>";
      return;
    }

    const headers = data.headers || [];
    const rows = data.rows || [];

    const wrap = el("div",{class:"card card-tight"});
    const tb = el("div",{class:"toolbar toolbar-compact"});
    const btnAdd = el("button",{class:"btn primary"},["Agregar fila"]);
    const search = el("input",{class:"input input-flex", placeholder:"Buscar…"});
    tb.append(btnAdd, search);
    wrap.appendChild(tb);

    const meta = el("div",{class:"small compact-meta"},[`Filas: ${rows.length} · Columnas: ${headers.length}`]);
    wrap.appendChild(meta);

    const tableWrap = el("div",{class:"table-wrap excel-wrap"});
    const table = el("table",{class:"compact-table"});
    const thead = el("thead");
    const trh = el("tr");
    headers.forEach(h=> trh.appendChild(el("th",{},[String(h||"")])));
    trh.appendChild(el("th",{},["Acciones"]));
    thead.appendChild(trh);
    const tbody = el("tbody");
    table.append(thead, tbody);
    tableWrap.appendChild(table);
    wrap.appendChild(tableWrap);

    function passFilter(row){
      const q = (search.value||"").trim().toLowerCase();
      if(!q) return true;
      return JSON.stringify(row).toLowerCase().includes(q);
    }

    function renderBody(){
      tbody.innerHTML="";
      rows.filter(passFilter).forEach((r)=>{
        const idx = rows.indexOf(r);
        const tr = el("tr");
        headers.forEach((h, c)=>{
          const td = el("td",{contenteditable:"true"});
          td.textContent = r[c] ?? "";
          td.addEventListener("input",()=>{
            rows[idx][c] = td.textContent;
            saveSheet(name, {headers, rows});
            meta.textContent = `Filas: ${rows.length} · Columnas: ${headers.length}`;
          });
          tr.appendChild(td);
        });
        const act = el("td",{class:"center sticky-action"});
        const del = el("button",{class:"btn btn-small"},["Eliminar"]);
        del.addEventListener("click",()=>{
          rows.splice(idx,1);
          saveSheet(name, {headers, rows});
          renderBody();
          meta.textContent = `Filas: ${rows.length} · Columnas: ${headers.length}`;
        });
        act.appendChild(del);
        tr.appendChild(act);
        tbody.appendChild(tr);
      });
    }

    btnAdd.addEventListener("click",()=>{
      rows.push(headers.map(()=> ""));
      saveSheet(name, {headers, rows});
      renderBody();
      meta.textContent = `Filas: ${rows.length} · Columnas: ${headers.length}`;
    });
    search.addEventListener("input", renderBody);

    tableMount.innerHTML="";
    tableMount.appendChild(wrap);
    renderBody();
  }

  function refreshSheetSelector(preferredSheet){
    const sheets = getAvailableSheets();
    fillSelect(sheets, preferredSheet);
    refreshStatus();
    if(select.value) renderSheet(select.value);
    else tableMount.innerHTML = "<div class='small'>No hay hojas disponibles. Puedes subir un archivo Excel para verlo aquí o restaurar/importar datos si deseas volver a cargarlos.</div>";
  }

  let currentBuiltinSnap = await loadBuiltinSnapshot();
  refreshSheetSelector();

  select.addEventListener("change",()=> renderSheet(select.value));

  btnUpload.addEventListener("click",()=> excelFile.click());

  excelFile.addEventListener("change", async ()=>{
    const file = excelFile.files?.[0];
    if(!file) return;
    try{
      const snapshot = await readExcelFile(file);
      const sheetNames = Object.keys(snapshot.sheets || {});
      if(!sheetNames.length){
        alert("El archivo no tiene hojas con datos visibles.");
        return;
      }
      const db = Storage.load();
      db.excel_uploaded_snapshot = snapshot;
      db.excel_uploaded_name = file.name;
      db.excel_uploaded_edits = {};
      Storage.save(db);
      SaveStatus.dirty();
      refreshSheetSelector(sheetNames[0]);
      alert("Excel cargado correctamente.");
    }catch(err){
      console.error(err);
      alert("No se pudo cargar el Excel. Revisa que sea un archivo .xlsx o .xls válido.");
    }finally{
      excelFile.value = "";
    }
  });

  btnDeleteExcel.addEventListener("click",()=>{
    const db = Storage.load();
    if(!db.excel_uploaded_snapshot){
      alert("No hay un Excel cargado para eliminar.");
      return;
    }
    if(!confirm("¿Eliminar el Excel cargado y volver al Excel base de la app?")) return;
    delete db.excel_uploaded_snapshot;
    delete db.excel_uploaded_name;
    delete db.excel_uploaded_edits;
    Storage.save(db);
    SaveStatus.dirty();
    refreshSheetSelector();
  });


  btnClearView.addEventListener("click",()=>{
    const db = Storage.load();
    const active = getActiveSource(db);

    if(active){
      if(!confirm("¿Vaciar Excel (vista)? Esto eliminará el Excel cargado y todas sus ediciones locales.")) return;
      db.excel_uploaded_snapshot = null;
      db.excel_uploaded_name = "";
      db.excel_uploaded_edits = {};
      Storage.save(db);
      SaveStatus.dirty();
      refreshSheetSelector();
      alert("Se vació el Excel cargado de la vista.");
      return;
    }

    if(db.excel_builtin_cleared){
      alert("Excel (vista) ya está vacío.");
      return;
    }

    if(!confirm("¿Vaciar Excel (vista)? Esto eliminará de la vista el Excel base incluido en la app y sus ediciones locales.")) return;
    db.excel_edits = {};
    db.excel_builtin_cleared = true;
    Storage.save(db);
    SaveStatus.dirty();
    refreshSheetSelector();
    alert("Excel (vista) quedó vacío.");
  });

  btnReset.addEventListener("click",()=>{
    const name = select.value;
    if(!name) return;
    const db = Storage.load();
    const active = getActiveSource(db);
    const key = active ? "excel_uploaded_edits" : "excel_edits";
    db[key] = db[key] || {};
    if(!db[key][name]){
      alert("Esta hoja no tiene cambios locales para restaurar.");
      return;
    }
    if(!confirm("¿Restaurar esta hoja a la copia original de la fuente actual?")) return;
    delete db[key][name];
    Storage.save(db);
    SaveStatus.dirty();
    renderSheet(name);
  });
}
