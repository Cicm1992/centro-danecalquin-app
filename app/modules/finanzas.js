function mostrarFinanzas(){
  const mount = document.getElementById("contenido");
  mount.innerHTML = "";

  function loadRows(){
    const db = Storage.load();
    db.finanzas = db.finanzas || [];
    return db.finanzas;
  }

  function saveRows(rows){
    const db = Storage.load();
    db.finanzas = rows;
    Storage.save(db);
    SaveStatus.dirty();
  }

  function makeId(){
    return "fin_" + Math.random().toString(16).slice(2) + "_" + Date.now().toString(16);
  }

  function todayISO(){
    return new Date().toISOString().slice(0,10);
  }

  function normDate(s){
    return String(s || "").trim().slice(0,10);
  }

  function normText(s){
    return String(s ?? "").trim().toLowerCase();
  }

  function validateRow(row){
    if(!normDate(row.fecha)){
      return { ok:false, message:"Debes ingresar una fecha." };
    }
    return { ok:true };
  }

  function computeSaldo(row){
    return num(row.ingreso) - num(row.egreso);
  }

  let selectedDate = todayISO();

  function setSelectedDate(date){
    selectedDate = normDate(date) || todayISO();
    const hint = document.getElementById("finDayHint");
    if(hint) hint.textContent = `Seleccionado: ${selectedDate}`;
    renderCalendar();
    renderDayPanel();
  }

  const header = el("div",{class:"card"});
  header.appendChild(el("div",{html:`
    <h2 style="margin:0 0 6px 0">Finanzas • Ingresos y Egresos</h2>
    <div class="small">
      Puedes agregar fecha manualmente o desde calendario. También puedes agregar, editar y eliminar movimientos.
    </div>
  `}));

  const form = el("div",{class:"card"});
  form.appendChild(el("div",{html:`<h3 style="margin:0 0 10px 0">Nuevo movimiento</h3>`}));

  const formRow = el("div",{style:"display:grid;grid-template-columns:repeat(6,1fr);gap:12px"});

  const boxFecha = el("div");
  boxFecha.appendChild(el("div",{class:"small",style:"font-weight:700;margin-bottom:4px"},["Fecha"]));
  const inpFecha = el("input",{class:"input", type:"date", value: todayISO()});
  boxFecha.appendChild(inpFecha);

  const boxDetalle = el("div");
  boxDetalle.appendChild(el("div",{class:"small",style:"font-weight:700;margin-bottom:4px"},["Detalle"]));
  const inpDetalle = el("input",{class:"input", placeholder:"Ej: Venta producto"});
  boxDetalle.appendChild(inpDetalle);

  const boxCategoria = el("div");
  boxCategoria.appendChild(el("div",{class:"small",style:"font-weight:700;margin-bottom:4px"},["Categoría"]));
  const inpCategoria = el("input",{class:"input", placeholder:"Ej: Ventas / Compras"});
  boxCategoria.appendChild(inpCategoria);

  const boxIngreso = el("div");
  boxIngreso.appendChild(el("div",{class:"small",style:"font-weight:700;margin-bottom:4px"},["Ingreso ($)"]));
  const inpIngreso = el("input",{class:"input", type:"number", step:"1", min:"0", value:"0"});
  boxIngreso.appendChild(inpIngreso);

  const boxEgreso = el("div");
  boxEgreso.appendChild(el("div",{class:"small",style:"font-weight:700;margin-bottom:4px"},["Egreso ($)"]));
  const inpEgreso = el("input",{class:"input", type:"number", step:"1", min:"0", value:"0"});
  boxEgreso.appendChild(inpEgreso);

  const boxBtn = el("div",{style:"display:flex;align-items:end"});
  const btnAdd = el("button",{class:"btn primary"},["Agregar"]);
  boxBtn.appendChild(btnAdd);

  formRow.append(
    boxFecha,
    boxDetalle,
    boxCategoria,
    boxIngreso,
    boxEgreso,
    boxBtn
  );
  form.appendChild(formRow);

  const grid = el("div",{class:"grid2"});

  const calCard = el("div",{class:"card"});
  calCard.appendChild(el("div",{html:`<h3 style="margin:0 0 10px 0">Calendario</h3>`}));

  const calTools = el("div",{class:"toolbar"});
  const month = el("input",{class:"input", type:"month", value: todayISO().slice(0,7)});
  const btnToday = el("button",{class:"btn"},["Hoy"]);
  calTools.append(month, btnToday);
  calCard.appendChild(calTools);

  const cal = el("div");
  calCard.appendChild(cal);

  const dayCard = el("div",{class:"card"});
  dayCard.appendChild(el("div",{html:`<h3 style="margin:0 0 10px 0">Movimientos del día</h3><div class="small" id="finDayHint"></div>`}));

  const dayTools = el("div",{class:"toolbar"});
  const daySearch = el("input",{class:"input", placeholder:"Buscar en el día…"});
  const btnUseSelectedDate = el("button",{class:"btn"},["Usar fecha seleccionada"]);
  dayTools.append(daySearch, btnUseSelectedDate);
  dayCard.appendChild(dayTools);

  const dayContent = el("div");
  dayCard.appendChild(dayContent);

  grid.append(calCard, dayCard);

  const listCard = el("div",{class:"card"});
  listCard.appendChild(el("div",{html:`<h3 style="margin:0 0 10px 0">Listado general</h3><div class="small">Puedes editar fecha, detalle, categoría, ingreso y egreso.</div>`}));

  const listTools = el("div",{class:"toolbar"});
  const search = el("input",{class:"input", placeholder:"Buscar… (fecha, detalle, categoría)"});
  const btnClear = el("button",{class:"btn danger"},["Borrar todo"]);
  listTools.append(search, btnClear);
  listCard.appendChild(listTools);

  const table = el("table");
  table.appendChild(el("thead",{},[
    el("tr",{},[
      el("th",{},["Fecha"]),
      el("th",{},["Detalle"]),
      el("th",{},["Categoría"]),
      el("th",{},["Ingreso"]),
      el("th",{},["Egreso"]),
      el("th",{},["Saldo"]),
      el("th",{},["Acciones"])
    ])
  ]));
  const tbody = el("tbody");
  const tfoot = el("tfoot");
  table.append(tbody, tfoot);
  const tableWrap = el("div",{class:"table-wrap"});
  tableWrap.appendChild(table);
  listCard.appendChild(tableWrap);

  mount.append(header, form, grid, listCard);

  function passFilter(row){
    const q = normText(search.value);
    if(!q) return true;
    return normText(JSON.stringify(row)).includes(q);
  }

  function passDayFilter(row){
    const q = normText(daySearch.value);
    if(!q) return true;
    return normText(JSON.stringify(row)).includes(q);
  }

  function renderCalendar(){
    const ym = month.value || todayISO().slice(0,7);
    const [Y,M] = ym.split("-").map(Number);

    const first = new Date(Y, M-1, 1);
    const last = new Date(Y, M, 0);
    const startDow = (first.getDay()+6)%7;
    const days = last.getDate();

    const rows = loadRows();
    const counts = new Map();

    rows.forEach(r=>{
      const d = normDate(r.fecha);
      if(!d) return;
      counts.set(d, (counts.get(d) || 0) + 1);
    });

    const box = el("div",{style:"display:grid;grid-template-columns:repeat(7,1fr);gap:8px"});
    ["L","M","M","J","V","S","D"].forEach(x=>{
      box.appendChild(el("div",{class:"small",style:"text-align:center;font-weight:800"},[x]));
    });

    for(let i=0;i<startDow;i++) box.appendChild(el("div",{}));

    for(let d=1; d<=days; d++){
      const iso = new Date(Y, M-1, d).toISOString().slice(0,10);
      const c = counts.get(iso) || 0;

      const cell = el("div",{
        class:"card",
        style:`padding:10px;border-radius:14px;min-height:72px;cursor:pointer;${iso===selectedDate?"outline:2px solid #1f6feb":""}`
      });

      cell.appendChild(el("div",{style:"font-weight:800"},[String(d)]));

      if(c){
        cell.appendChild(el("div",{class:"badge warn",style:"margin-top:6px;display:inline-block"},[`${c} mov.`]));
      }else{
        cell.appendChild(el("div",{class:"small"},["—"]));
      }

      cell.addEventListener("click",()=>{
        setSelectedDate(iso);
      });

      box.appendChild(cell);
    }

    cal.innerHTML = "";
    cal.appendChild(box);
  }

  function renderDayPanel(){
    const rows = loadRows()
      .filter(r => normDate(r.fecha) === selectedDate)
      .filter(passDayFilter)
      .slice()
      .sort((a,b)=> normDate(a.fecha).localeCompare(normDate(b.fecha)));

    const wrap = el("div");

    const totalIng = rows.reduce((a,r)=>a+num(r.ingreso),0);
    const totalEgr = rows.reduce((a,r)=>a+num(r.egreso),0);
    const totalSal = totalIng - totalEgr;

    const top = el("div",{class:"row"});
    const c1 = el("div",{class:"card kpi", html:`<div class="small">Ingresos del día</div><div class="big">$ ${fmtCLP(totalIng)}</div>`});
    const c2 = el("div",{class:"card kpi", html:`<div class="small">Egresos del día</div><div class="big">$ ${fmtCLP(totalEgr)}</div>`});
    const c3 = el("div",{class:"card kpi", html:`<div class="small">Saldo del día</div><div class="big">$ ${fmtCLP(totalSal)}</div>`});
    top.append(c1,c2,c3);
    wrap.appendChild(top);

    const list = el("div",{class:"card"});
    list.appendChild(el("div",{html:`<h4 style="margin:0 0 8px 0">Registros del día</h4>`}));

    if(!rows.length){
      list.appendChild(el("div",{class:"small"},["No hay movimientos para esta fecha."]));
    }else{
      rows.forEach(r=>{
        const line = el("div",{style:"border:1px solid var(--line);border-radius:14px;padding:10px;margin:8px 0;background:#fff"});
        const saldo = computeSaldo(r);

        const head = el("div",{style:"display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap"});
        const left = el("div",{html:`
          <b>${r.detalle || "(Sin detalle)"}</b>
          <div class="small">${r.categoria || "Sin categoría"}</div>
          <div class="small">Ingreso: $ ${fmtCLP(num(r.ingreso))} • Egreso: $ ${fmtCLP(num(r.egreso))} • Saldo: $ ${fmtCLP(saldo)}</div>
        `});
        head.appendChild(left);

        const actions = el("div",{style:"margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"});
        const btnEdit = el("button",{class:"btn"},["Editar en listado"]);
        const btnDelete = el("button",{class:"btn danger"},["Eliminar"]);

        btnEdit.addEventListener("click",()=>{
          search.value = r.detalle || r.fecha || "";
          renderGeneralTable();
        });

        btnDelete.addEventListener("click",()=>{
          if(!confirm("¿Eliminar este movimiento?")) return;
          const all = loadRows().filter(x=>x.id !== r.id);
          saveRows(all);
          renderCalendar();
          renderDayPanel();
          renderGeneralTable();
        });

        actions.append(btnEdit, btnDelete);
        line.append(head, actions);
        list.appendChild(line);
      });
    }

    wrap.appendChild(list);

    dayContent.innerHTML = "";
    dayContent.appendChild(wrap);
  }

  function renderGeneralTable(){
    const rows = loadRows()
      .slice()
      .sort((a,b)=> normDate(a.fecha).localeCompare(normDate(b.fecha)))
      .filter(passFilter);

    tbody.innerHTML = "";

    rows.forEach(r=>{
      const tr = el("tr");

      const tdFecha = el("td");
      const inpFechaRow = el("input",{class:"input", type:"date", value:normDate(r.fecha)});
      inpFechaRow.style.minWidth = "145px";
      tdFecha.appendChild(inpFechaRow);

      const tdDet = el("td");
      const inpDetRow = el("input",{class:"input", value:r.detalle || ""});
      inpDetRow.style.minWidth = "200px";
      tdDet.appendChild(inpDetRow);

      const tdCat = el("td");
      const inpCatRow = el("input",{class:"input", value:r.categoria || ""});
      inpCatRow.style.minWidth = "160px";
      tdCat.appendChild(inpCatRow);

      const tdIng = el("td");
      const inpIngRow = el("input",{class:"input", type:"number", step:"1", min:"0", value:r.ingreso || "0"});
      inpIngRow.style.maxWidth = "120px";
      tdIng.appendChild(inpIngRow);

      const tdEgr = el("td");
      const inpEgrRow = el("input",{class:"input", type:"number", step:"1", min:"0", value:r.egreso || "0"});
      inpEgrRow.style.maxWidth = "120px";
      tdEgr.appendChild(inpEgrRow);

      const tdSaldo = el("td",{class:"right"},[`$ ${fmtCLP(computeSaldo(r))}`]);

      function refreshSaldo(){
        const temp = {
          ...r,
          ingreso: inpIngRow.value,
          egreso: inpEgrRow.value
        };
        tdSaldo.textContent = `$ ${fmtCLP(computeSaldo(temp))}`;
      }

      inpIngRow.addEventListener("input", refreshSaldo);
      inpEgrRow.addEventListener("input", refreshSaldo);

      const tdAcc = el("td",{class:"center"});
      const btnSave = el("button",{class:"btn primary"},["Guardar"]);
      const btnDelete = el("button",{class:"btn danger"},["Eliminar"]);
      tdAcc.append(btnSave, document.createTextNode(" "), btnDelete);

      btnSave.addEventListener("click",()=>{
        const next = {
          ...r,
          fecha: normDate(inpFechaRow.value),
          detalle: String(inpDetRow.value || "").trim(),
          categoria: String(inpCatRow.value || "").trim(),
          ingreso: String(inpIngRow.value || "0"),
          egreso: String(inpEgrRow.value || "0")
        };

        const v = validateRow(next);
        if(!v.ok){
          alert(v.message);
          return;
        }

        const all = loadRows();
        const i = all.findIndex(x=>x.id === r.id);
        if(i >= 0){
          all[i] = next;
          saveRows(all);
          renderCalendar();
          renderDayPanel();
          renderGeneralTable();
        }
      });

      btnDelete.addEventListener("click",()=>{
        if(!confirm("¿Eliminar este movimiento?")) return;
        const all = loadRows().filter(x=>x.id !== r.id);
        saveRows(all);
        renderCalendar();
        renderDayPanel();
        renderGeneralTable();
      });

      tr.append(tdFecha, tdDet, tdCat, tdIng, tdEgr, tdSaldo, tdAcc);
      tbody.appendChild(tr);
    });

    const totalIng = rows.reduce((a,r)=>a+num(r.ingreso),0);
    const totalEgr = rows.reduce((a,r)=>a+num(r.egreso),0);
    const totalSal = totalIng - totalEgr;

    tfoot.innerHTML = "";
    const trf = el("tr");
    trf.appendChild(el("td",{colspan:"5"},["TOTAL"]));
    trf.appendChild(el("td",{class:"right"},[`$ ${fmtCLP(totalSal)}`]));
    trf.appendChild(el("td",{},[""]));
    tfoot.appendChild(trf);
  }

  btnAdd.addEventListener("click",()=>{
    const row = {
      id: makeId(),
      fecha: normDate(inpFecha.value),
      detalle: String(inpDetalle.value || "").trim(),
      categoria: String(inpCategoria.value || "").trim(),
      ingreso: String(inpIngreso.value || "0"),
      egreso: String(inpEgreso.value || "0")
    };

    const v = validateRow(row);
    if(!v.ok){
      alert(v.message);
      return;
    }

    const all = loadRows();
    all.push(row);
    saveRows(all);

    inpDetalle.value = "";
    inpCategoria.value = "";
    inpIngreso.value = "0";
    inpEgreso.value = "0";

    setSelectedDate(row.fecha || todayISO());
    renderCalendar();
    renderDayPanel();
    renderGeneralTable();
  });

  btnClear.addEventListener("click",()=>{
    if(!confirm("¿Borrar TODOS los movimientos de finanzas?")) return;
    saveRows([]);
    renderCalendar();
    renderDayPanel();
    renderGeneralTable();
  });

  btnToday.addEventListener("click",()=>{
    const today = todayISO();
    month.value = today.slice(0,7);
    setSelectedDate(today);
  });

  btnUseSelectedDate.addEventListener("click",()=>{
    inpFecha.value = selectedDate;
  });

  search.addEventListener("input", renderGeneralTable);
  daySearch.addEventListener("input", renderDayPanel);

  month.addEventListener("input",()=>{
    renderCalendar();
  });

  setSelectedDate(todayISO());
  renderCalendar();
  renderDayPanel();
  renderGeneralTable();
}