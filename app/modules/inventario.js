
function mostrarInventario(){
  const mount = document.getElementById("contenido");

  renderTable({
    mount,
    title: "Inventario",
    key: "inventario",
    helpText: "Alerta de stock: cantidad ≤ mínimo. Valor = cantidad × costo.",
    columns: [
      {id:"producto", label:"Producto", default:""},
      {id:"categoria", label:"Categoría", default:""},
      {id:"cantidad", label:"Cantidad", default:"0", align:"right"},
      {id:"minimo", label:"Mínimo", default:"0", align:"right"},
      {id:"costo", label:"Costo unit.", default:"0", align:"right"}
    ],
    computed: [
      {label:"Valor", align:"right", compute:(row)=> fmtCLP(num(row.cantidad)*num(row.costo))},
      {label:"Estado", compute:(row)=> (num(row.cantidad) <= num(row.minimo||0) ? "STOCK BAJO" : "OK")}
    ],
    totals: [
      {compute:(rows)=> fmtCLP(rows.reduce((a,r)=>a+(num(r.cantidad)*num(r.costo)),0))},
      {compute:(rows)=> ""}
    ]
  });

  // Add badges in Estado column (8th column: 5 + 2 computed + acciones => Estado is 7th cell)
  const estadoCells = document.querySelectorAll("table tbody tr td:nth-child(7)");
  estadoCells.forEach(td=>{
    const v = (td.textContent||"").trim();
    td.innerHTML = "";
    const badge = document.createElement("span");
    badge.className = "badge " + (v==="OK" ? "good" : "bad");
    badge.textContent = v;
    td.appendChild(badge);
  });
}
