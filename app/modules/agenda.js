function mostrarAgenda(){
  const mount = document.getElementById("contenido");
  mount.innerHTML = "";

  // =========================
  // DB helpers
  // =========================
  function loadDB(){
    return Storage.load();
  }
  function saveDB(db){
    Storage.save(db);
    SaveStatus.dirty();
  }
  function loadRows(){
    const db = loadDB();
    db.agenda = db.agenda || [];
    return db.agenda;
  }
  function saveRows(rows){
    const db = loadDB();
    db.agenda = rows;
    saveDB(db);
  }

  function loadSettings(){
    const db = loadDB();
    db.agenda_settings = db.agenda_settings || {};

    const defaults = {
      slotMinutes: 30,
      startHHMM: "08:00",
      endHHMM: "20:00",
      closedWeekdays: [0],
      closedDates: [],
      holidayDates: [],
      closedRanges: [] // [{id, from:"YYYY-MM-DD", to:"YYYY-MM-DD", label:"Vacaciones"}]
    };

    const merged = { ...defaults, ...db.agenda_settings };
    merged.closedWeekdays = Array.isArray(merged.closedWeekdays) ? merged.closedWeekdays : [];
    merged.closedDates = Array.isArray(merged.closedDates) ? merged.closedDates : [];
    merged.holidayDates = Array.isArray(merged.holidayDates) ? merged.holidayDates : [];
    merged.closedRanges = Array.isArray(merged.closedRanges) ? merged.closedRanges : [];
    merged.slotMinutes = [15,30,60].includes(Number(merged.slotMinutes)) ? Number(merged.slotMinutes) : 30;

    db.agenda_settings = merged;
    saveDB(db);
    return merged;
  }

  function saveSettings(next){
    const db = loadDB();
    db.agenda_settings = next;
    saveDB(db);
  }

  // =========================
  // Utils
  // =========================
  function makeId(){
    return "id_" + Math.random().toString(16).slice(2) + "_" + Date.now().toString(16);
  }

  function normDT(s){ return String(s || "").trim(); }
  function datePart(dt){ const s = normDT(dt); return s.includes("T") ? s.split("T")[0] : s.slice(0,10); }
  function timePart(dt){ const s = normDT(dt); return s.includes("T") ? s.split("T")[1] : ""; }
  function normText(s){ return String(s ?? "").trim().toLowerCase(); }
  function todayISO(){ return new Date().toISOString().slice(0,10); }

  function hhmmToMinutes(hhmm){
    const [h,m] = String(hhmm).split(":").map(Number);
    return h*60 + m;
  }

  function minutesToHHMM(mins){
    const h = Math.floor(mins/60);
    const m = mins%60;
    return String(h).padStart(2,"0")+":"+String(m).padStart(2,"0");
  }

  function buildSlots(settings){
    const start = hhmmToMinutes(settings.startHHMM);
    const end = hhmmToMinutes(settings.endHHMM);
    const step = settings.slotMinutes;
    const out = [];
    for(let t = start; t < end; t += step){
      out.push(minutesToHHMM(t));
    }
    return out;
  }

  function dtToRange(dt, durationMin){
    const d = datePart(dt);
    const t = timePart(dt);
    const startM = hhmmToMinutes(t);
    const endM = startM + Number(durationMin || 0);
    return { date: d, startM, endM };
  }

  function overlaps(aStart, aEnd, bStart, bEnd){
    return aStart < bEnd && bStart < aEnd;
  }

  function isISODateInRange(isoDate, from, to){
    if(!isoDate || !from || !to) return false;
    return isoDate >= from && isoDate <= to;
  }

  // =========================
  // Closed / holiday rules
  // =========================
  function isClosedDay(isoDate, settings){
    const d = new Date(isoDate + "T00:00");
    const wd = d.getDay();

    if(settings.closedWeekdays.includes(wd)){
      return { closed:true, reason:"Día sin atención (día de semana)" };
    }

    if(settings.closedDates.includes(isoDate)){
      return { closed:true, reason:"Día bloqueado (sin atención)" };
    }

    const range = settings.closedRanges.find(r => isISODateInRange(isoDate, r.from, r.to));
    if(range){
      return { closed:true, reason:`Cierre por rango${range.label ? " • " + range.label : ""}` };
    }

    if(settings.holidayDates.includes(isoDate)){
      return { closed:true, reason:"Feriado" };
    }

    return { closed:false, reason:"" };
  }

  function withinBusinessHours(dt, durationMin, settings){
    const t = timePart(dt);
    if(!t) return false;
    const start = hhmmToMinutes(t);
    const end = start + Number(durationMin || 0);
    const open = hhmmToMinutes(settings.startHHMM);
    const close = hhmmToMinutes(settings.endHHMM);
    return start >= open && end <= close;
  }

  // =========================
  // Validation
  // =========================
  function validate(item, ignoreId = null, settings = null){
    settings = settings || loadSettings();

    const dt = normDT(item.dateTime);
    if(!dt) return { ok:false, message:"Debes seleccionar fecha y hora." };

    const d = datePart(dt);
    const closed = isClosedDay(d, settings);
    if(closed.closed){
      return { ok:false, message:`No se puede agendar el ${d}: ${closed.reason}.` };
    }

    const dur = Number(item.duracion || 0);
    if(![15,30,45,60,90,120,150,180].includes(dur)){
      return { ok:false, message:"Duración inválida. Usa 30/60/90/120 o múltiplos permitidos." };
    }

    if(!withinBusinessHours(dt, dur, settings)){
      return { ok:false, message:`Fuera de horario. Debe quedar dentro de ${settings.startHHMM}–${settings.endHHMM}.` };
    }

    if(!String(item.detalle || "").trim()){
      return { ok:false, message:"Debes escribir el detalle de lo agendado." };
    }

    const mail = String(item.correo || "").trim();
    const cel = String(item.celular || "").trim();

    if(!mail && !cel){
      return { ok:false, message:"Debes dejar un correo y/o celular para confirmar." };
    }
    if(mail && !mail.includes("@")){
      return { ok:false, message:"El correo parece inválido (debe incluir @)." };
    }
    if(cel && cel.replace(/[^\d]/g,"").length < 7){
      return { ok:false, message:"El celular parece muy corto. Revisa el número." };
    }

    const { date, startM, endM } = dtToRange(dt, dur);
    const rows = loadRows();

    for(const r of rows){
      if(r.id === ignoreId) continue;
      if(datePart(r.dateTime) !== date) continue;

      const rDur = Number(r.duracion || 0);
      const rr = dtToRange(r.dateTime, rDur);

      if(overlaps(startM, endM, rr.startM, rr.endM)){
        return {
          ok:false,
          message:`Conflicto con otra cita: ${timePart(r.dateTime)} (${rDur} min) • ${r.detalle || ""}`
        };
      }
    }

    return { ok:true };
  }

  // =========================
  // State
  // =========================
  let settings = loadSettings();
  let DAY_SLOTS = buildSlots(settings);
  let selectedDate = todayISO();

  function setSelectedDate(isoDate){
    selectedDate = isoDate;
    const hint = document.getElementById("dayHint");
    if(hint) hint.textContent = `Seleccionado: ${selectedDate}`;
    renderDayPanel();
  }

  async function copyText(text){
    try{
      await navigator.clipboard.writeText(String(text || ""));
      alert("Copiado al portapapeles.");
    }catch(e){
      const ta = document.createElement("textarea");
      ta.value = String(text || "");
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      alert("Copiado al portapapeles.");
    }
  }

  function refreshSettings(){
    settings = loadSettings();
    DAY_SLOTS = buildSlots(settings);
  }

  // =========================
  // UI
  // =========================
  const header = el("div",{class:"card"});
  header.appendChild(el("div",{html:`
    <h2 style="margin:0 0 6px 0">Agenda</h2>
    <div class="small">
      Duración + bloqueo por rangos + feriados + días sin atención + cierres por rango.
    </div>
  `}));

  // ===== Configuración
  const cfg = el("div",{class:"card"});
  cfg.appendChild(el("div",{html:`<h3 style="margin:0 0 10px 0">Configuración de atención</h3>`}));

  const cfgRow1 = el("div",{class:"toolbar"});
  const inpStart = el("input",{class:"input", type:"time", value: settings.startHHMM});
  const inpEnd = el("input",{class:"input", type:"time", value: settings.endHHMM});
  const selSlot = el("select",{class:"input"});
  [15,30,60].forEach(v=>{
    const o = document.createElement("option");
    o.value = String(v);
    o.textContent = `Bloques ${v} min`;
    selSlot.appendChild(o);
  });
  selSlot.value = String(settings.slotMinutes);
  const btnSaveCfg = el("button",{class:"btn primary"},["Guardar config"]);
  cfgRow1.append(
    el("span",{class:"small"},["Inicio:"]),
    inpStart,
    el("span",{class:"small"},["Fin:"]),
    inpEnd,
    selSlot,
    btnSaveCfg
  );
  cfg.appendChild(cfgRow1);

  // Días cerrados por semana
  const wdNames = ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"];
  const wdBox = el("div",{style:"display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:8px"});
  wdBox.appendChild(el("div",{class:"small",style:"font-weight:800"},["Días cerrados (semana):"]));
  const wdChecks = [];
  wdNames.forEach((name, idx)=>{
    const label = el("label",{style:"display:flex;gap:6px;align-items:center;background:#fff;border:1px solid var(--line);padding:8px 10px;border-radius:999px;cursor:pointer"});
    const cb = el("input",{type:"checkbox"});
    cb.checked = settings.closedWeekdays.includes(idx);
    wdChecks.push({idx, cb});
    label.append(cb, el("span",{},[name]));
    wdBox.appendChild(label);
  });
  cfg.appendChild(wdBox);

  // Fechas sueltas
  const cfgRow2 = el("div",{class:"toolbar"});
  const inpClosedDate = el("input",{class:"input", type:"date"});
  const btnAddClosed = el("button",{class:"btn"},["Agregar día cerrado"]);
  const inpHoliday = el("input",{class:"input", type:"date"});
  const btnAddHoliday = el("button",{class:"btn"},["Agregar feriado"]);
  cfgRow2.append(inpClosedDate, btnAddClosed, inpHoliday, btnAddHoliday);
  cfg.appendChild(cfgRow2);

  // Rangos cerrados
  const rangeCard = el("div",{class:"card"});
  rangeCard.appendChild(el("div",{html:`<h4 style="margin:0 0 8px 0">Agregar cierre por rango</h4><div class="small">Ejemplo: vacaciones, mantención o días sin atención por varios días.</div>`}));
  const rangeRow = el("div",{class:"toolbar"});
  const inpRangeFrom = el("input",{class:"input", type:"date"});
  const inpRangeTo = el("input",{class:"input", type:"date"});
  const inpRangeLabel = el("input",{class:"input", placeholder:"Motivo (ej: Vacaciones)"});
  const btnAddRange = el("button",{class:"btn primary"},["Agregar rango cerrado"]);
  rangeRow.append(inpRangeFrom, inpRangeTo, inpRangeLabel, btnAddRange);
  rangeCard.appendChild(rangeRow);
  cfg.appendChild(rangeCard);

  const lists = el("div",{class:"grid2"});
  const closedList = el("div",{class:"card"});
  const holidayList = el("div",{class:"card"});
  const rangesList = el("div",{class:"card"});
  closedList.appendChild(el("div",{html:`<h4 style="margin:0 0 8px 0">Fechas sin atención</h4><div class="small">Bloquea agendar en estas fechas.</div>`}));
  holidayList.appendChild(el("div",{html:`<h4 style="margin:0 0 8px 0">Feriados</h4><div class="small">Bloquea agendar en feriados.</div>`}));
  rangesList.appendChild(el("div",{html:`<h4 style="margin:0 0 8px 0">Cierres por rango</h4><div class="small">Bloquea varios días seguidos.</div>`}));
  const closedUl = el("div");
  const holidayUl = el("div");
  const rangesUl = el("div");
  closedList.appendChild(closedUl);
  holidayList.appendChild(holidayUl);
  rangesList.appendChild(rangesUl);
  lists.append(closedList, holidayList);
  cfg.appendChild(lists);
  cfg.appendChild(rangesList);

  // ===== Formulario nuevo
  const form = el("div",{class:"card"});
  form.appendChild(el("div",{html:`<h3 style="margin:0 0 10px 0">Nuevo agendamiento</h3>`}));

  const formRow = el("div",{class:"toolbar"});
  const inpDT = el("input",{class:"input", type:"datetime-local"});
  const selDur = el("select",{class:"input"});
  [30,60,90,120].forEach(v=>{
    const o = document.createElement("option");
    o.value = String(v);
    o.textContent = `Duración ${v} min`;
    selDur.appendChild(o);
  });
  selDur.value = "30";
  const inpDetalle = el("input",{class:"input", placeholder:"Detalle (obligatorio)"});
  inpDetalle.style.minWidth = "320px";
  const inpCorreo = el("input",{class:"input", type:"email", placeholder:"Correo (opcional si dejas celular)"});
  const inpCel = el("input",{class:"input", placeholder:"Celular (opcional si dejas correo)"});
  const btnAdd = el("button",{class:"btn primary"},["Agendar"]);
  formRow.append(inpDT, selDur, inpDetalle, inpCorreo, inpCel, btnAdd);
  form.appendChild(formRow);
  form.appendChild(el("div",{class:"small", html:`* No se permiten solapes y tampoco se puede agendar en días cerrados, feriados o rangos bloqueados.`}));

  // ===== Calendario + panel día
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
  dayCard.appendChild(el("div",{html:`<h3 style="margin:0 0 10px 0">Día seleccionado</h3><div class="small" id="dayHint"></div>`}));
  const dayTools = el("div",{class:"toolbar"});
  const daySearch = el("input",{class:"input", placeholder:"Buscar en el día…"});
  const viewSel = el("select",{class:"input"});
  ["Línea de tiempo","Lista"].forEach(v=>{
    const o = document.createElement("option");
    o.value = v;
    o.textContent = v;
    viewSel.appendChild(o);
  });
  viewSel.value = "Línea de tiempo";
  dayTools.append(daySearch, viewSel);
  dayCard.appendChild(dayTools);
  const dayContent = el("div");
  dayCard.appendChild(dayContent);

  grid.append(calCard, dayCard);

  // ===== Listado general
  const listCard = el("div",{class:"card"});
  listCard.appendChild(el("div",{html:`<h3 style="margin:0 0 10px 0">Listado general</h3><div class="small">Editar con duración + bloqueo de solapes y días cerrados.</div>`}));

  const tools = el("div",{class:"toolbar"});
  const search = el("input",{class:"input", placeholder:"Buscar… (detalle, correo, celular, fecha/hora)"});
  const btnClear = el("button",{class:"btn danger"},["Borrar todo"]);
  tools.append(search, btnClear);
  listCard.appendChild(tools);

  const table = el("table");
  table.appendChild(el("thead",{},[
    el("tr",{},[
      el("th",{},["Fecha y hora"]),
      el("th",{},["Duración"]),
      el("th",{},["Detalle"]),
      el("th",{},["Correo"]),
      el("th",{},["Celular"]),
      el("th",{},["Estado"]),
      el("th",{},["Acciones"])
    ])
  ]));
  const tbody = el("tbody");
  table.appendChild(tbody);
  const tableWrap = el("div",{class:"table-wrap"});
  tableWrap.appendChild(table);
  listCard.appendChild(tableWrap);

  mount.append(header, cfg, form, grid, listCard);

  // =========================
  // Render helpers
  // =========================
  function passFilter(r){
    const q = normText(search.value);
    if(!q) return true;
    return normText(JSON.stringify(r)).includes(q);
  }

  function passDayFilter(r){
    const q = normText(daySearch.value);
    if(!q) return true;
    return normText(JSON.stringify(r)).includes(q);
  }

  function renderSettingsLists(){
    refreshSettings();

    closedUl.innerHTML = "";
    holidayUl.innerHTML = "";
    rangesUl.innerHTML = "";

    if(!settings.closedDates.length){
      closedUl.appendChild(el("div",{class:"small"},["(Sin fechas)"]));
    }
    settings.closedDates.slice().sort().forEach(d=>{
      const line = el("div",{style:"display:flex;justify-content:space-between;gap:8px;align-items:center;margin:6px 0"});
      line.appendChild(el("span",{class:"badge bad"},[d]));
      const del = el("button",{class:"btn danger"},["Quitar"]);
      del.addEventListener("click",()=>{
        const next = loadSettings();
        next.closedDates = next.closedDates.filter(x=>x !== d);
        saveSettings(next);
        renderSettingsLists();
        renderCalendar();
        renderDayPanel();
        renderGeneralTable();
      });
      line.appendChild(del);
      closedUl.appendChild(line);
    });

    if(!settings.holidayDates.length){
      holidayUl.appendChild(el("div",{class:"small"},["(Sin feriados)"]));
    }
    settings.holidayDates.slice().sort().forEach(d=>{
      const line = el("div",{style:"display:flex;justify-content:space-between;gap:8px;align-items:center;margin:6px 0"});
      line.appendChild(el("span",{class:"badge warn"},[d]));
      const del = el("button",{class:"btn danger"},["Quitar"]);
      del.addEventListener("click",()=>{
        const next = loadSettings();
        next.holidayDates = next.holidayDates.filter(x=>x !== d);
        saveSettings(next);
        renderSettingsLists();
        renderCalendar();
        renderDayPanel();
        renderGeneralTable();
      });
      line.appendChild(del);
      holidayUl.appendChild(line);
    });

    if(!settings.closedRanges.length){
      rangesUl.appendChild(el("div",{class:"small"},["(Sin rangos)"]));
    }
    settings.closedRanges
      .slice()
      .sort((a,b)=> `${a.from}_${a.to}`.localeCompare(`${b.from}_${b.to}`))
      .forEach(r=>{
        const line = el("div",{style:"display:flex;justify-content:space-between;gap:8px;align-items:center;margin:6px 0;flex-wrap:wrap"});
        const txt = `${r.from} → ${r.to}${r.label ? " • " + r.label : ""}`;
        line.appendChild(el("span",{class:"badge bad"},[txt]));
        const del = el("button",{class:"btn danger"},["Quitar"]);
        del.addEventListener("click",()=>{
          const next = loadSettings();
          next.closedRanges = next.closedRanges.filter(x=>x.id !== r.id);
          saveSettings(next);
          renderSettingsLists();
          renderCalendar();
          renderDayPanel();
          renderGeneralTable();
        });
        line.appendChild(del);
        rangesUl.appendChild(line);
      });
  }

  function renderCalendar(){
    refreshSettings();

    const ym = month.value || todayISO().slice(0,7);
    const [Y,M] = ym.split("-").map(Number);
    const first = new Date(Y, M-1, 1);
    const last = new Date(Y, M, 0);
    const startDow = (first.getDay()+6)%7;
    const days = last.getDate();

    const rows = loadRows();
    const counts = new Map();
    rows.forEach(r=>{
      const d = datePart(r.dateTime);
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
      const closed = isClosedDay(iso, settings);

      const cellStyle = [
        "padding:10px;border-radius:14px;min-height:74px;cursor:pointer",
        iso===selectedDate ? "outline:2px solid #1f6feb" : "",
        closed.closed ? "opacity:.7" : ""
      ].join(";");

      const cell = el("div",{class:"card",style:cellStyle});
      cell.appendChild(el("div",{style:"font-weight:800"},[String(d)]));

      if(closed.closed){
        cell.appendChild(el("div",{class:"badge bad",style:"margin-top:6px;display:inline-block"},["Cerrado"]));
      }else if(c){
        cell.appendChild(el("div",{class:"badge warn",style:"margin-top:6px;display:inline-block"},[`${c} ag.`]));
      }else{
        cell.appendChild(el("div",{class:"small"},["—"]));
      }

      cell.addEventListener("click",()=>{
        setSelectedDate(iso);
        renderCalendar();
      });

      box.appendChild(cell);
    }

    cal.innerHTML = "";
    cal.appendChild(box);
  }

  function renderDayPanel(){
    refreshSettings();

    const hint = document.getElementById("dayHint");
    if(hint) hint.textContent = `Seleccionado: ${selectedDate}`;

    const closed = isClosedDay(selectedDate, settings);
    const rowsAll = loadRows()
      .filter(r=> datePart(r.dateTime) === selectedDate)
      .slice()
      .sort((a,b)=> normDT(a.dateTime).localeCompare(normDT(b.dateTime)));

    const rows = rowsAll.filter(passDayFilter);

    const wrap = el("div");

    if(closed.closed){
      const closedCard = el("div",{class:"card"});
      closedCard.appendChild(el("div",{html:`<h4 style="margin:0 0 8px 0">Sin atención</h4><div class="small">${closed.reason}</div>`}));
      wrap.appendChild(closedCard);
      dayContent.innerHTML = "";
      dayContent.appendChild(wrap);
      return;
    }

    const occupiedTimes = new Set();
    rowsAll.forEach(r=>{
      const dur = Number(r.duracion || 0);
      const rr = dtToRange(r.dateTime, dur);
      DAY_SLOTS.forEach(t=>{
        const sm = hhmmToMinutes(t);
        const em = sm + settings.slotMinutes;
        if(overlaps(sm, em, rr.startM, rr.endM)) occupiedTimes.add(t);
      });
    });

    const available = DAY_SLOTS.filter(t => !occupiedTimes.has(t));

    const top = el("div",{class:"row"});
    const occCard = el("div",{class:"card kpi", style:"min-width:260px"});
    occCard.appendChild(el("div",{class:"small"},["Bloques ocupados"]));
    occCard.appendChild(el("div",{class:"big"},[String(occupiedTimes.size)]));
    const availCard = el("div",{class:"card kpi", style:"min-width:260px"});
    availCard.appendChild(el("div",{class:"small"},["Bloques disponibles"]));
    availCard.appendChild(el("div",{class:"big"},[String(available.length)]));
    top.append(occCard, availCard);
    wrap.appendChild(top);

    const availBox = el("div",{class:"card"});
    availBox.appendChild(el("div",{html:`<h4 style="margin:0 0 8px 0">Disponibles</h4><div class="small">Clic para prellenar el inicio.</div>`}));
    const chips = el("div",{style:"display:flex;flex-wrap:wrap;gap:8px"});
    if(!available.length){
      chips.appendChild(el("span",{class:"badge bad"},["Sin disponibilidad"]));
    }else{
      available.forEach(t=>{
        const b = el("button",{class:"btn", style:"padding:8px 10px;border-radius:999px"},[t]);
        b.addEventListener("click",()=>{
          inpDT.value = `${selectedDate}T${t}`;
          inpDetalle.focus();
        });
        chips.appendChild(b);
      });
    }
    availBox.appendChild(chips);
    wrap.appendChild(availBox);

    const view = viewSel.value;

    if(view === "Línea de tiempo"){
      const tl = el("div",{class:"card"});
      tl.appendChild(el("div",{html:`<h4 style="margin:0 0 8px 0">Línea de tiempo</h4><div class="small">Los bloques reflejan la duración.</div>`}));

      const timeline = el("div",{class:"timeline"});
      const startMap = new Map();
      rowsAll.forEach(r=> startMap.set(timePart(r.dateTime), r));
      const skip = new Set();

      DAY_SLOTS.forEach(t=>{
        if(skip.has(t)) return;

        const slot = el("div",{class:"slot"});
        const timeBox = el("div",{class:"slot-time"},[t]);
        const ev = startMap.get(t);

        if(!ev){
          if(occupiedTimes.has(t)){
            const busy = el("div",{class:"slot-busy"},["Ocupado"]);
            slot.append(timeBox, busy);
          }else{
            const empty = el("div",{class:"slot-empty"},["Disponible"]);
            slot.append(timeBox, empty);
          }
          timeline.appendChild(slot);
          return;
        }

        const dur = Number(ev.duracion || 0);
        const span = Math.max(1, Math.round(dur / settings.slotMinutes));

        for(let i=1;i<span;i++){
          const nextIdx = DAY_SLOTS.indexOf(t) + i;
          if(nextIdx >= 0 && nextIdx < DAY_SLOTS.length){
            skip.add(DAY_SLOTS[nextIdx]);
          }
        }

        const statusCls = (ev.estado==="Confirmado") ? "good" : (ev.estado==="Cancelado" ? "bad" : "warn");
        const box = el("div",{class:"slot-event"});
        box.style.minHeight = `calc(var(--slotH) * ${span} + ${(span-1)*10}px)`;

        const head = el("div",{style:"display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap"});
        const left = el("div",{html:`<b>${ev.detalle || ""}</b><div class="small">${(ev.correo||"")}${(ev.correo&&ev.celular)?" • ":""}${(ev.celular||"")}</div><div class="small">Duración: ${dur} min</div>`});
        const badge = el("span",{class:"badge " + statusCls},[ev.estado || "Pendiente"]);
        head.append(left, badge);

        const actions = el("div",{style:"margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"});
        const btnConfirm = el("button",{class:"btn primary"},["Confirmar"]);
        const btnCancel = el("button",{class:"btn"},["Cancelar"]);
        const btnCopy = el("button",{class:"btn"},["Copiar contacto"]);
        const btnDel = el("button",{class:"btn danger"},["Eliminar"]);

        btnConfirm.addEventListener("click",()=>{
          const all = loadRows();
          const i = all.findIndex(x=>x.id===ev.id);
          if(i >= 0){
            all[i] = { ...all[i], estado:"Confirmado" };
            saveRows(all);
            renderCalendar(); renderDayPanel(); renderGeneralTable();
          }
        });

        btnCancel.addEventListener("click",()=>{
          const all = loadRows();
          const i = all.findIndex(x=>x.id===ev.id);
          if(i >= 0){
            all[i] = { ...all[i], estado:"Cancelado" };
            saveRows(all);
            renderCalendar(); renderDayPanel(); renderGeneralTable();
          }
        });

        btnCopy.addEventListener("click",()=>{
          const txt = [ev.correo || "", ev.celular || ""].filter(Boolean).join(" • ");
          copyText(txt);
        });

        btnDel.addEventListener("click",()=>{
          if(!confirm("¿Eliminar este agendamiento?")) return;
          const all = loadRows().filter(x=>x.id !== ev.id);
          saveRows(all);
          renderCalendar(); renderDayPanel(); renderGeneralTable();
        });

        actions.append(btnConfirm, btnCancel, btnCopy, btnDel);
        box.append(head, actions);

        slot.append(timeBox, box);
        timeline.appendChild(slot);
      });

      tl.appendChild(timeline);
      wrap.appendChild(tl);

    } else {
      const list = el("div",{class:"card"});
      list.appendChild(el("div",{html:`<h4 style="margin:0 0 8px 0">Agendados del día</h4>`}));

      if(!rows.length){
        list.appendChild(el("div",{class:"small"},["No hay agendamientos para este día."]));
      }else{
        rows.forEach(r=>{
          const line = el("div",{style:"border:1px solid var(--line);border-radius:14px;padding:10px;margin:8px 0;background:#fff"});
          const head = el("div",{style:"display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap"});
          const left = el("div",{html:`<b>${timePart(r.dateTime)}</b> • ${r.detalle || ""}<div class="small">Duración: ${r.duracion || ""} min</div><div class="small">${r.correo||""}${r.correo&&r.celular?" • ":""}${r.celular||""}</div>`});
          const estado = el("span",{class:"badge "+(r.estado==="Confirmado"?"good":(r.estado==="Cancelado"?"bad":"warn"))},[r.estado || "Pendiente"]);
          head.append(left, estado);

          const actions = el("div",{style:"margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"});
          const btnConfirm = el("button",{class:"btn primary"},["Confirmar"]);
          const btnCancel = el("button",{class:"btn"},["Cancelar"]);
          const btnCopy = el("button",{class:"btn"},["Copiar contacto"]);
          const btnDel = el("button",{class:"btn danger"},["Eliminar"]);

          btnConfirm.addEventListener("click",()=>{
            const all = loadRows();
            const i = all.findIndex(x=>x.id===r.id);
            if(i >= 0){
              all[i] = { ...all[i], estado:"Confirmado" };
              saveRows(all);
              renderCalendar(); renderDayPanel(); renderGeneralTable();
            }
          });

          btnCancel.addEventListener("click",()=>{
            const all = loadRows();
            const i = all.findIndex(x=>x.id===r.id);
            if(i >= 0){
              all[i] = { ...all[i], estado:"Cancelado" };
              saveRows(all);
              renderCalendar(); renderDayPanel(); renderGeneralTable();
            }
          });

          btnCopy.addEventListener("click",()=>{
            const txt = [r.correo || "", r.celular || ""].filter(Boolean).join(" • ");
            copyText(txt);
          });

          btnDel.addEventListener("click",()=>{
            if(!confirm("¿Eliminar este agendamiento?")) return;
            const all = loadRows().filter(x=>x.id !== r.id);
            saveRows(all);
            renderCalendar(); renderDayPanel(); renderGeneralTable();
          });

          actions.append(btnConfirm, btnCancel, btnCopy, btnDel);
          line.append(head, actions);
          list.appendChild(line);
        });
      }

      wrap.appendChild(list);
    }

    dayContent.innerHTML = "";
    dayContent.appendChild(wrap);
  }

  function renderGeneralTable(){
    refreshSettings();

    const rows = loadRows()
      .slice()
      .sort((a,b)=> normDT(a.dateTime).localeCompare(normDT(b.dateTime)))
      .filter(passFilter);

    tbody.innerHTML = "";

    rows.forEach(r=>{
      const tr = el("tr");

      const tdDT = el("td");
      const dtInput = el("input",{class:"input", type:"datetime-local", value:normDT(r.dateTime)});
      dtInput.style.minWidth = "210px";
      tdDT.appendChild(dtInput);

      const tdDur = el("td");
      const durSel = el("select",{class:"input"});
      [30,60,90,120].forEach(v=>{
        const o = document.createElement("option");
        o.value = String(v);
        o.textContent = `${v} min`;
        durSel.appendChild(o);
      });
      durSel.value = String(r.duracion || 30);
      tdDur.appendChild(durSel);

      const tdDet = el("td");
      const detInput = el("input",{class:"input", value:r.detalle || ""});
      detInput.style.minWidth = "260px";
      tdDet.appendChild(detInput);

      const tdMail = el("td");
      const mailInput = el("input",{class:"input", type:"email", value:r.correo || ""});
      mailInput.style.minWidth = "220px";
      tdMail.appendChild(mailInput);

      const tdCel = el("td");
      const celInput = el("input",{class:"input", value:r.celular || ""});
      celInput.style.minWidth = "160px";
      tdCel.appendChild(celInput);

      const tdEst = el("td");
      const estSel = el("select",{class:"input"});
      ["Pendiente","Confirmado","Cancelado"].forEach(opt=>{
        const o = document.createElement("option");
        o.value = opt;
        o.textContent = opt;
        estSel.appendChild(o);
      });
      estSel.value = r.estado || "Pendiente";
      tdEst.appendChild(estSel);

      const tdAcc = el("td",{class:"center"});
      const btnSave = el("button",{class:"btn primary"},["Guardar"]);
      const btnDel = el("button",{class:"btn danger"},["Eliminar"]);
      tdAcc.append(btnSave, document.createTextNode(" "), btnDel);

      btnSave.addEventListener("click",()=>{
        const next = {
          ...r,
          dateTime: normDT(dtInput.value),
          duracion: Number(durSel.value),
          detalle: String(detInput.value || "").trim(),
          correo: String(mailInput.value || "").trim(),
          celular: String(celInput.value || "").trim(),
          estado: estSel.value
        };

        const v = validate(next, r.id, settings);
        if(!v.ok){
          alert(v.message);
          return;
        }

        const all = loadRows();
        const i = all.findIndex(x=>x.id===r.id);
        if(i >= 0){
          all[i] = next;
          saveRows(all);
          setSelectedDate(datePart(next.dateTime) || selectedDate);
          renderSettingsLists();
          renderCalendar();
          renderDayPanel();
          renderGeneralTable();
        }
      });

      btnDel.addEventListener("click",()=>{
        if(!confirm("¿Eliminar este agendamiento?")) return;
        const all = loadRows().filter(x=>x.id !== r.id);
        saveRows(all);
        renderSettingsLists();
        renderCalendar();
        renderDayPanel();
        renderGeneralTable();
      });

      tr.append(tdDT, tdDur, tdDet, tdMail, tdCel, tdEst, tdAcc);
      tbody.appendChild(tr);
    });
  }

  // =========================
  // Events
  // =========================
  btnAdd.addEventListener("click",()=>{
    refreshSettings();

    const item = {
      id: makeId(),
      dateTime: normDT(inpDT.value),
      duracion: Number(selDur.value),
      detalle: String(inpDetalle.value || "").trim(),
      correo: String(inpCorreo.value || "").trim(),
      celular: String(inpCel.value || "").trim(),
      estado: "Pendiente"
    };

    const v = validate(item, null, settings);
    if(!v.ok){
      alert(v.message);
      return;
    }

    const all = loadRows();
    all.push(item);
    saveRows(all);

    inpDetalle.value = "";
    alert("Agendado correctamente.");

    setSelectedDate(datePart(item.dateTime) || selectedDate);
    renderSettingsLists();
    renderCalendar();
    renderDayPanel();
    renderGeneralTable();
  });

  btnClear.addEventListener("click",()=>{
    if(!confirm("¿Borrar TODOS los agendamientos?")) return;
    saveRows([]);
    renderSettingsLists();
    renderCalendar();
    renderDayPanel();
    renderGeneralTable();
  });

  search.addEventListener("input", renderGeneralTable);
  daySearch.addEventListener("input", renderDayPanel);
  viewSel.addEventListener("change", renderDayPanel);

  month.addEventListener("input", ()=>{
    renderCalendar();
    renderDayPanel();
  });

  btnToday.addEventListener("click",()=>{
    const t = todayISO();
    month.value = t.slice(0,7);
    setSelectedDate(t);
    renderCalendar();
  });

  btnSaveCfg.addEventListener("click",()=>{
    const next = loadSettings();
    next.startHHMM = inpStart.value || next.startHHMM;
    next.endHHMM = inpEnd.value || next.endHHMM;
    next.slotMinutes = Number(selSlot.value);
    next.closedWeekdays = wdChecks.filter(x=>x.cb.checked).map(x=>x.idx);

    if(hhmmToMinutes(next.endHHMM) <= hhmmToMinutes(next.startHHMM)){
      alert("El horario de fin debe ser mayor que el de inicio.");
      return;
    }

    saveSettings(next);
    refreshSettings();
    alert("Configuración guardada.");
    renderSettingsLists();
    renderCalendar();
    renderDayPanel();
    renderGeneralTable();
  });

  btnAddClosed.addEventListener("click",()=>{
    const d = inpClosedDate.value;
    if(!d){
      alert("Selecciona una fecha.");
      return;
    }
    const next = loadSettings();
    if(!next.closedDates.includes(d)) next.closedDates.push(d);
    saveSettings(next);
    inpClosedDate.value = "";
    refreshSettings();
    renderSettingsLists();
    renderCalendar();
    renderDayPanel();
    renderGeneralTable();
  });

  btnAddHoliday.addEventListener("click",()=>{
    const d = inpHoliday.value;
    if(!d){
      alert("Selecciona una fecha.");
      return;
    }
    const next = loadSettings();
    if(!next.holidayDates.includes(d)) next.holidayDates.push(d);
    saveSettings(next);
    inpHoliday.value = "";
    refreshSettings();
    renderSettingsLists();
    renderCalendar();
    renderDayPanel();
    renderGeneralTable();
  });

  btnAddRange.addEventListener("click",()=>{
    const from = inpRangeFrom.value;
    const to = inpRangeTo.value;
    const label = String(inpRangeLabel.value || "").trim();

    if(!from || !to){
      alert("Debes seleccionar fecha desde y hasta.");
      return;
    }
    if(to < from){
      alert("La fecha final no puede ser menor que la inicial.");
      return;
    }

    const next = loadSettings();

    const exists = next.closedRanges.some(r => r.from === from && r.to === to && normText(r.label) === normText(label));
    if(!exists){
      next.closedRanges.push({
        id: makeId(),
        from,
        to,
        label
      });
    }

    saveSettings(next);
    inpRangeFrom.value = "";
    inpRangeTo.value = "";
    inpRangeLabel.value = "";
    refreshSettings();
    renderSettingsLists();
    renderCalendar();
    renderDayPanel();
    renderGeneralTable();
  });

  // =========================
  // Init
  // =========================
  setSelectedDate(selectedDate);
  renderSettingsLists();
  renderCalendar();
  renderDayPanel();
  renderGeneralTable();
}