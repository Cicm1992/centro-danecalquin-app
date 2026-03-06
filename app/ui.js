function fmtCLP(n){
  const v = Number(n||0);
  return v.toLocaleString("es-CL");
}

function num(v){
  if(v === null || v === undefined) return 0;
  if(typeof v === "number") return v;
  const s = String(v).replace(/\./g,"").replace(/,/g,".").replace(/[^0-9\-\.]/g,"").trim();
  const x = Number(s);
  return Number.isFinite(x) ? x : 0;
}

function normText(s){
  return String(s ?? "").trim().toLowerCase();
}

function todayISO(){
  return new Date().toISOString().slice(0,10);
}

function nowISO(){
  return new Date().toISOString().slice(0,19);
}

function el(tag, attrs={}, children=[]){
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k,v])=>{
    if(k==="class") node.className = v;
    else if(k==="html") node.innerHTML = v;
    else if(k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  });
  children.forEach(c=>node.appendChild(typeof c==="string" ? document.createTextNode(c) : c));
  return node;
}

// ===== Inventario helpers =====
function getInventoryItem(producto){
  const db = Storage.load();
  db.inventario = db.inventario || [];
  const key = normText(producto);
  return db.inventario.find(x => normText(x.producto) === key) || null;
}

function getStock(producto){
  const item = getInventoryItem(producto);
  return item ? num(item.cantidad) : null; // null => no existe
}

function logMovimiento({fecha, tipo, producto, cantidad, stock_antes, stock_despues, referencia, nota}){
  const db = Storage.load();
  db.movimientos = db.movimientos || [];
  db.movimientos.unshift({
    fecha: fecha || todayISO(),
    fecha_hora: nowISO(),
    tipo: tipo || "Ajuste",
    producto: producto || "",
    cantidad: String(cantidad ?? ""),
    stock_antes: String(stock_antes ?? ""),
    stock_despues: String(stock_despues ?? ""),
    referencia: referencia || "",
    nota: nota || ""
  });
  Storage.save(db);
  SaveStatus.dirty();
}

/**
 * Aplica delta al inventario y registra movimiento.
 * delta < 0 descuenta; delta > 0 agrega/devuelve.
 * meta: {tipo, referencia, nota}
 */
function applyInventoryDelta(producto, delta, meta = {}){
  const db = Storage.load();
  db.inventario = db.inventario || [];
  db.movimientos = db.movimientos || [];

  const pKey = normText(producto);
  if(!pKey) return {ok:false, message:"Producto vacío."};

  const item = db.inventario.find(x => normText(x.producto) === pKey);
  if(!item){
    return {ok:false, message:`Producto no existe en inventario: "${producto}"`};
  }

  const before = num(item.cantidad);
  const next = before + Number(delta);

  if(next < 0){
    return {ok:false, message:`Stock insuficiente. Stock actual: ${before}, intento descontar: ${Math.abs(delta)}.`};
  }

  item.cantidad = String(next);
  Storage.save(db);
  SaveStatus.dirty();

  // movimiento
  logMovimiento({
    fecha: meta.fecha || todayISO(),
    tipo: meta.tipo || (delta < 0 ? "Venta" : "Devolución/Ajuste"),
    producto,
    cantidad: delta,
    stock_antes: before,
    stock_despues: next,
    referencia: meta.referencia || "",
    nota: meta.nota || ""
  });

  return {ok:true, before, after: next};
}

// ===== Tabla genérica =====
function renderTable({mount, title, key, columns, computed=[], totals=[], helpText}){
  const card = el("div",{class:"card"});
  if(title){
    card.appendChild(el("div",{html:`<h2 style="margin:0 0 6px 0">${title}</h2>${helpText?`<div class="small">${helpText}</div>`:""}`}));
  }

  const toolbar = el("div",{class:"toolbar"});
  const btnAdd = el("button",{class:"btn primary"},["Agregar"]);
  const btnClear = el("button",{class:"btn danger"},["Borrar todo"]);
  const search = el("input",{class:"input",placeholder:"Buscar…"});
  toolbar.append(btnAdd, btnClear, search);
  card.appendChild(toolbar);

  const table = el("table");
  const thead = el("thead");
  const trh = el("tr");
  columns.forEach(c=> trh.appendChild(el("th",{},[c.label])));
  computed.forEach(c=> trh.appendChild(el("th",{},[c.label])));
  trh.appendChild(el("th",{},["Acciones"]));
  thead.appendChild(trh);

  const tbody = el("tbody");
  const tfoot = el("tfoot");

  table.append(thead, tbody, tfoot);
  const tableWrap = el("div",{class:"table-wrap"});
  tableWrap.appendChild(table);
  card.appendChild(tableWrap);
  mount.innerHTML="";
  mount.appendChild(card);

  function getRows(){ return (Storage.load()[key] || []); }

  function setRows(rows){
    const next = Storage.load();
    next[key]=rows;
    Storage.save(next);
    SaveStatus.dirty();
  }

  function makeEmptyRow(){
    const row = {};
    columns.forEach(c=> row[c.id] = c.default ?? "");
    return row;
  }

  function passFilter(row){
    const q = (search.value||"").trim().toLowerCase();
    if(!q) return true;
    return JSON.stringify(row).toLowerCase().includes(q);
  }

  function render(){
    const all = getRows();
    const rows = all.filter(passFilter);
    tbody.innerHTML="";

    rows.forEach((row)=>{
      const idx = all.indexOf(row);
      const tr = el("tr");

      columns.forEach(col=>{
        const td = el("td",{contenteditable:"true"});
        td.textContent = row[col.id] ?? "";
        if(col.align==="right") td.classList.add("right");
        td.addEventListener("input",()=>{
          const updated = getRows();
          updated[idx] = {...updated[idx], [col.id]: td.textContent};
          setRows(updated);
          renderFoot();
        });
        tr.appendChild(td);
      });

      computed.forEach(comp=>{
        const td = el("td",{class: comp.align==="right" ? "right" : ""});
        td.textContent = comp.compute(row, getRows());
        tr.appendChild(td);
      });

      const actions = el("td",{class:"center"});
      const del = el("button",{class:"btn"},["Eliminar"]);
      del.addEventListener("click",()=>{
        const updated = getRows();
        updated.splice(idx,1);
        setRows(updated);
        render();
      });
      actions.appendChild(del);
      tr.appendChild(actions);
      tbody.appendChild(tr);
    });

    renderFoot();
  }

  function renderFoot(){
    tfoot.innerHTML="";
    if(!totals.length) return;

    const rows = getRows().filter(passFilter);
    const tr = el("tr");
    tr.appendChild(el("td",{colspan:String(columns.length)},["TOTAL"]));

    for(let i=0;i<computed.length;i++){
      const v = totals[i]?.compute(rows) ?? "";
      tr.appendChild(el("td",{class:"right"},[String(v)]));
    }
    tr.appendChild(el("td",{},[""]));
    tfoot.appendChild(tr);
  }

  btnAdd.addEventListener("click",()=>{
    const updated = getRows();
    updated.push(makeEmptyRow());
    setRows(updated);
    render();
  });

  btnClear.addEventListener("click",()=>{
    if(!confirm("¿Seguro que quieres borrar todo?")) return;
    setRows([]);
    render();
  });

  search.addEventListener("input", render);

  render();
}

// ===== Gráfico simple =====
function drawBarChart(canvas, items, {valueKey="value", labelKey="label", title=""} = {}){
  const ctx = canvas.getContext("2d");
  const dpr = devicePixelRatio || 1;

  const cssW = canvas.clientWidth || 600;
  const cssH = 260;

  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);

  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0,0,w,h);

  const padL = 50*dpr;
  const padR = 16*dpr;
  const padT = 36*dpr;
  const padB = 38*dpr;

  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  if(title){
    ctx.font = `${14*dpr}px system-ui`;
    ctx.globalAlpha = 0.9;
    ctx.fillText(title, padL, 20*dpr);
    ctx.globalAlpha = 1;
  }

  const vals = items.map(d=> Number(d[valueKey]||0));
  const maxV = Math.max(1, ...vals.map(v=>Math.abs(v)));

  // Si todos son positivos, base abajo. Si hay negativos, base en 0 al medio.
  const hasNegative = vals.some(v => v < 0);

  function yFor(v){
    if(hasNegative){
      return padT + (1 - ((v + maxV) / (2*maxV))) * innerH;
    }
    return padT + (1 - (v / maxV)) * innerH;
  }

  const yZero = hasNegative ? yFor(0) : (h - padB);

  // Ejes
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.moveTo(padL, padT);
  ctx.lineTo(padL, h-padB);
  ctx.lineTo(w-padR, h-padB);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Línea 0 si hay negativos
  if(hasNegative){
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.moveTo(padL, yZero);
    ctx.lineTo(w-padR, yZero);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Etiquetas Y
  ctx.font = `${12*dpr}px system-ui`;
  ctx.globalAlpha = 0.65;
  ctx.fillText(`$ ${maxV.toLocaleString("es-CL")}`, 6*dpr, padT + 4*dpr);
  if(hasNegative){
    ctx.fillText(`$ 0`, 6*dpr, yZero + 4*dpr);
    ctx.fillText(`$ -${maxV.toLocaleString("es-CL")}`, 6*dpr, h - padB);
  }else{
    ctx.fillText(`$ 0`, 6*dpr, h - padB);
  }
  ctx.globalAlpha = 1;

  const n = items.length || 1;
  const gap = 10*dpr;
  const barW = Math.max(14*dpr, (innerW - gap*(n-1))/n);

  items.forEach((d,i)=>{
    const v = Number(d[valueKey]||0);
    const x = padL + i*(barW+gap);

    let barTop, barH;

    if(hasNegative){
      const yVal = yFor(v);
      barTop = Math.min(yVal, yZero);
      barH = Math.abs(yZero - yVal);
    }else{
      const yVal = yFor(v);
      barTop = yVal;
      barH = (h - padB) - yVal;
    }

    ctx.globalAlpha = 0.9;
    ctx.fillRect(x, barTop, barW, Math.max(barH, 1));
    ctx.globalAlpha = 1;

    // Valor arriba/abajo
    ctx.font = `${12*dpr}px system-ui`;
    ctx.globalAlpha = 0.85;
    const txt = `$ ${Math.round(v).toLocaleString("es-CL")}`;
    const txtY = v >= 0 ? (barTop - 6*dpr) : (barTop + barH + 14*dpr);
    ctx.fillText(txt, x, txtY);
    ctx.globalAlpha = 1;

    // Label mes
    ctx.font = `${12*dpr}px system-ui`;
    ctx.fillText(String(d[labelKey]).slice(0,7), x, h - 12*dpr);
  });
}