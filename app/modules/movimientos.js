function mostrarMovimientos(){
  const mount = document.getElementById("contenido");
  const db = Storage.load();
  db.movimientos = db.movimientos || [];

  const card = el("div",{class:"card"});
  card.appendChild(el("div",{html:`
    <h2 style="margin:0 0 6px 0">Movimientos de Inventario</h2>
    <div class="small">Registro automático: ventas, devoluciones y ajustes. Puedes buscar.</div>
  `}));

  const toolbar = el("div",{class:"toolbar"});
  const search = el("input",{class:"input",placeholder:"Buscar… (producto, tipo, referencia)"});  
  const btnClear = el("button",{class:"btn danger"},["Borrar historial"]);
  toolbar.append(search, btnClear);
  card.appendChild(toolbar);

  const table = el("table");
  table.appendChild(el("thead",{},[
    el("tr",{},[
      el("th",{},["Fecha"]),
      el("th",{},["Hora"]),
      el("th",{},["Tipo"]),
      el("th",{},["Producto"]),
      el("th",{},["Cantidad (Δ)"]),
      el("th",{},["Stock antes"]),
      el("th",{},["Stock después"]),
      el("th",{},["Referencia"]),
      el("th",{},["Nota"])
    ])
  ]));

  const tbody = el("tbody");
  table.appendChild(tbody);
  card.appendChild(table);

  mount.innerHTML="";
  mount.appendChild(card);

  function pass(m){
    const q = normText(search.value);
    if(!q) return true;
    return normText(JSON.stringify(m)).includes(q);
  }

  function render(){
    const db2 = Storage.load();
    const movs = (db2.movimientos||[]).filter(pass);
    tbody.innerHTML="";

    movs.slice(0, 1000).forEach(m=>{
      const tr = el("tr");
      const delta = num(m.cantidad);
      const badgeCls = delta < 0 ? "bad" : "good";
      tr.append(
        el("td",{},[String(m.fecha||"")]),
        el("td",{},[String(m.fecha_hora||"").slice(11,19)]),
        el("td",{},[String(m.tipo||"")]),
        el("td",{},[String(m.producto||"")]),
        el("td",{class:"right"},[
          (delta<0 ? "-" : "+") + fmtCLP(Math.abs(delta))
        ]),
        el("td",{class:"right"},[String(m.stock_antes ?? "")]),
        el("td",{class:"right"},[String(m.stock_despues ?? "")]),
        el("td",{},[String(m.referencia||"")]),
        el("td",{},[String(m.nota||"")])
      );
      // marcar la celda de delta con badge suave
      tr.children[4].innerHTML = `<span class="badge ${badgeCls}">${tr.children[4].textContent}</span>`;
      tbody.appendChild(tr);
    });
  }

  btnClear.addEventListener("click",()=>{
    if(!confirm("¿Borrar TODO el historial de movimientos?")) return;
    const db2 = Storage.load();
    db2.movimientos = [];
    Storage.save(db2);
    SaveStatus.dirty();
    render();
  });

  search.addEventListener("input", render);

  render();
}