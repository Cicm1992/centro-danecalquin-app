function mostrarDashboard(){
  const mount = document.getElementById("contenido");
  const db = Storage.load();

  const fin = db.finanzas || [];
  const ven = db.ventas || [];
  const inv = db.inventario || [];

  const totalIngresos = fin.reduce((a,r)=>a+num(r.ingreso),0);
  const totalEgresos = fin.reduce((a,r)=>a+num(r.egreso),0);
  const saldo = totalIngresos - totalEgresos;

  const totalVentas = ven.reduce((a,r)=>a+(num(r.cantidad)*num(r.precio)),0);
  const itemsInv = inv.length;
  const lowStock = inv.filter(r=> num(r.cantidad) <= num(r.minimo||0)).length;

  mount.innerHTML = "";

  // KPIs
  const kpis = el("div",{class:"row"});

  const c1 = el("div",{class:"card kpi", html:`
    <div class="small">Saldo</div>
    <div class="big">$ ${fmtCLP(saldo)}</div>
    <div class="small">Ingresos: $ ${fmtCLP(totalIngresos)} • Egresos: $ ${fmtCLP(totalEgresos)}</div>
  `});

  const c2 = el("div",{class:"card kpi", html:`
    <div class="small">Ventas</div>
    <div class="big">$ ${fmtCLP(totalVentas)}</div>
    <div class="small">Total calculado (cantidad × precio)</div>
  `});

  const c3 = el("div",{class:"card kpi", html:`
    <div class="small">Inventario</div>
    <div class="big">${itemsInv}</div>
    <div class="small">${lowStock} con stock bajo</div>
  `});

  kpis.append(c1,c2,c3);
  mount.appendChild(kpis);

  // Agrupar finanzas por mes
  const byMonth = new Map();

  fin.forEach(r=>{
    const d = String(r.fecha || "").slice(0,7);
    if(!d) return;

    const prev = byMonth.get(d) || {
      label: d,
      ingresos: 0,
      egresos: 0,
      saldo: 0
    };

    prev.ingresos += num(r.ingreso);
    prev.egresos += num(r.egreso);
    prev.saldo = prev.ingresos - prev.egresos;

    byMonth.set(d, prev);
  });

  const series = Array.from(byMonth.values())
    .sort((a,b)=>a.label.localeCompare(b.label))
    .slice(-12);

  // Grid gráficos
  const chartsGrid = el("div",{class:"grid2"});

  // Gráfico ingresos
  const cardIng = el("div",{class:"card"});
  cardIng.appendChild(el("div",{html:`
    <h3 style="margin:0 0 8px 0">Ingresos por mes</h3>
    <div class="small">Suma de todos los ingresos registrados en cada mes</div>
  `}));
  const canvasIng = el("canvas");
  canvasIng.style.width = "100%";
  cardIng.appendChild(canvasIng);

  // Gráfico egresos
  const cardEgr = el("div",{class:"card"});
  cardEgr.appendChild(el("div",{html:`
    <h3 style="margin:0 0 8px 0">Egresos por mes</h3>
    <div class="small">Suma de todos los egresos registrados en cada mes</div>
  `}));
  const canvasEgr = el("canvas");
  canvasEgr.style.width = "100%";
  cardEgr.appendChild(canvasEgr);

  // Gráfico saldo
  const cardSal = el("div",{class:"card"});
  cardSal.appendChild(el("div",{html:`
    <h3 style="margin:0 0 8px 0">Saldo por mes</h3>
    <div class="small">Saldo mensual = ingresos del mes - egresos del mes</div>
  `}));
  const canvasSal = el("canvas");
  canvasSal.style.width = "100%";
  cardSal.appendChild(canvasSal);

  // Alertas inventario
  const cardAlert = el("div",{class:"card"});
  cardAlert.appendChild(el("div",{html:`
    <h3 style="margin:0 0 8px 0">Alertas inventario</h3>
    <div class="small">Cantidad ≤ mínimo</div>
  `}));

  const list = el("div");
  const alerts = inv.filter(r=> num(r.cantidad) <= num(r.minimo || 0));

  if(!alerts.length){
    list.appendChild(el("span",{class:"badge good"},["Sin alertas"]));
  }else{
    alerts.slice(0,12).forEach(r=>{
      const b = el("div",{style:"margin:8px 0"});
      const tag = el("span",{class:"badge bad"},[String(r.producto || "Producto")]);
      b.appendChild(tag);
      b.appendChild(document.createTextNode(`  • Cant: ${r.cantidad} • Mín: ${r.minimo || 0}`));
      list.appendChild(b);
    });
  }

  cardAlert.appendChild(list);

  chartsGrid.append(cardIng, cardEgr, cardSal, cardAlert);
  mount.appendChild(chartsGrid);

  // Dibujar gráficos
  drawBarChart(canvasIng, series, {
    labelKey: "label",
    valueKey: "ingresos",
    title: "Ingresos mensuales"
  });

  drawBarChart(canvasEgr, series, {
    labelKey: "label",
    valueKey: "egresos",
    title: "Egresos mensuales"
  });

  drawBarChart(canvasSal, series, {
    labelKey: "label",
    valueKey: "saldo",
    title: "Saldo mensual = Ingresos - Egresos"
  });
}