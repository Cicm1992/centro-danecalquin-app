function mostrarVentas(){
  const mount = document.getElementById("contenido");
  mount.innerHTML = "";

  const card = el("div",{class:"card"});
  card.appendChild(el("div",{html:`
    <h2 style="margin:0 0 6px 0">Ventas</h2>
    <div class="small">
      ✅ “Aplicar/Re-aplicar” descuenta stock una sola vez.<br>
      ✅ Si editas una venta aplicada: primero devuelve stock anterior y luego descuenta el nuevo.<br>
      ✅ Si eliminas una aplicada: devuelve stock.<br>
      🛑 Bloquea si no hay stock.<br>
      📦 Muestra stock disponible.<br>
      🧠 Arreglado: ya puedes escribir varios dígitos sin perder el foco.
    </div>
  `}));

  const toolbar = el("div",{class:"toolbar"});
  const btnAdd = el("button",{class:"btn primary"},["Agregar venta"]);
  const search = el("input",{class:"input",placeholder:"Buscar… (cliente, producto, fecha)"});  
  toolbar.append(btnAdd, search);
  card.appendChild(toolbar);

  const table = el("table");
  const thead = el("thead");
  thead.appendChild(el("tr",{},[
    el("th",{},["Fecha"]),
    el("th",{},["Cliente"]),
    el("th",{},["Producto"]),
    el("th",{},["Stock"]),
    el("th",{},["Cantidad"]),
    el("th",{},["Precio"]),
    el("th",{},["Total"]),
    el("th",{},["Estado"]),
    el("th",{},["Acciones"])
  ]));

  const tbody = el("tbody");
  table.append(thead, tbody);
  const tableWrap = el("div",{class:"table-wrap"});
  tableWrap.appendChild(table);
  card.appendChild(tableWrap);
  mount.appendChild(card);

  function loadDB(){ return Storage.load(); }
  function saveDB(db){ Storage.save(db); SaveStatus.dirty(); }

  function getRows(){
    const db = loadDB();
    db.ventas = db.ventas || [];
    return db.ventas;
  }

  function setRows(rows){
    const db = loadDB();
    db.ventas = rows;
    saveDB(db);
  }

  function updateRow(idx, patch){
    const rows = getRows();
    rows[idx] = { ...rows[idx], ...patch };
    setRows(rows);
    return rows[idx];
  }

  function getInventoryProducts(){
    const db = loadDB();
    const inv = db.inventario || [];
    return inv
      .map(x => String(x.producto ?? "").trim())
      .filter(x => x.length>0)
      .sort((a,b)=>a.localeCompare(b));
  }

  function makeRow(){
    return {
      fecha: new Date().toISOString().slice(0,10),
      cliente: "",
      producto: "",
      cantidad: "1",
      precio: "0",
      aplicada: false,
      applied_producto: "",
      applied_cantidad: "0"
    };
  }

  function passFilter(row){
    const q = normText(search.value);
    if(!q) return true;
    return normText(JSON.stringify(row)).includes(q);
  }

  function stockInfo(producto){
    if(!producto) return { exists:false, stock:null };
    const s = getStock(producto);
    if(s === null) return { exists:false, stock:null };
    return { exists:true, stock: s };
  }

  function badgeForStock(producto){
    if(!producto) return {text:"—", cls:"warn"};
    const info = stockInfo(producto);
    if(!info.exists) return {text:"No existe", cls:"bad"};
    if(info.stock <= 0) return {text:`0`, cls:"bad"};
    return {text:String(info.stock), cls:"good"};
  }

  // Stock disponible considerando Re-aplicar:
  // - Si la venta está aplicada y el producto elegido es el mismo que el aplicado,
  //   al re-aplicar se devolverá prevCant y luego se descontará newCant:
  //   disponible = stockActual + prevCant
  // - Si cambia de producto, lo devuelto va al producto anterior, así que:
  //   disponible = stockActual del nuevo producto
  function availableForApply(row){
    const prod = row.producto;
    const info = stockInfo(prod);
    if(!info.exists) return null;

    const stock = info.stock;
    if(row.aplicada && normText(row.applied_producto) === normText(prod)){
      const prev = num(row.applied_cantidad);
      return stock + prev;
    }
    return stock;
  }

  function computeTotal(row){
    return num(row.cantidad) * num(row.precio);
  }

  function refreshRowUI({row, tdTotal, stockBadge, btnAplicar}){
    // total
    tdTotal.textContent = `$ ${fmtCLP(computeTotal(row))}`;

    // stock badge
    const sb = badgeForStock(row.producto);
    stockBadge.className = `badge ${sb.cls}`;
    stockBadge.textContent = sb.text;

    // botón aplicar/reaplicar
    btnAplicar.textContent = row.aplicada ? "Re-aplicar" : "Aplicar";

    const cant = num(row.cantidad);
    const avail = availableForApply(row);

    const ok =
      !!row.producto &&
      cant > 0 &&
      avail !== null &&
      avail >= cant;

    btnAplicar.disabled = !ok;
    btnAplicar.style.opacity = ok ? "1" : "0.55";
    btnAplicar.title = ok ? "" : "Stock insuficiente o producto inválido.";
  }

  function render(){
    const rows = getRows();
    const productos = getInventoryProducts();

    tbody.innerHTML = "";

    rows.filter(passFilter).forEach((row)=>{
      const idx = rows.indexOf(row);
      const tr = el("tr");

      // Fecha (input para evitar problemas de foco)
      const tdFecha = el("td");
      const inpFecha = el("input",{class:"input", type:"date", value: row.fecha ?? ""});
      inpFecha.style.minWidth = "120px";
      inpFecha.style.width = "100%";
      inpFecha.addEventListener("input",()=> updateRow(idx,{fecha: inpFecha.value}));
      tdFecha.appendChild(inpFecha);

      // Cliente
      const tdCliente = el("td");
      const inpCliente = el("input",{class:"input", value: row.cliente ?? ""});
      inpCliente.style.minWidth = "140px";
      inpCliente.style.width = "100%";
      inpCliente.addEventListener("input",()=> updateRow(idx,{cliente: inpCliente.value}));
      tdCliente.appendChild(inpCliente);

      // Producto
      const tdProd = el("td");
      const sel = el("select",{class:"input", style:"min-width:160px;width:100%"});
      sel.appendChild(el("option",{value:""},["— Seleccionar —"]));
      productos.forEach(p=> sel.appendChild(el("option",{value:p},[p])));

      if(row.producto && !productos.some(p=>normText(p)===normText(row.producto))){
        sel.appendChild(el("option",{value:row.producto},[`(No está en inventario) ${row.producto}`]));
      }

      sel.value = row.producto ?? "";
      tdProd.appendChild(sel);

      // Stock
      const tdStock = el("td",{class:"center"});
      const stockBadge = el("span",{class:"badge warn"},["—"]);
      tdStock.appendChild(stockBadge);

      // Cantidad (INPUT => arregla “solo 1 dígito”)
      const tdCant = el("td",{class:"right"});
      const inpCant = el("input",{class:"input", type:"number", step:"1", min:"0", value: row.cantidad ?? "1"});
      inpCant.style.maxWidth = "100px";
      tdCant.appendChild(inpCant);

      // Precio (INPUT)
      const tdPrecio = el("td",{class:"right"});
      const inpPrecio = el("input",{class:"input", type:"number", step:"1", min:"0", value: row.precio ?? "0"});
      inpPrecio.style.maxWidth = "110px";
      tdPrecio.appendChild(inpPrecio);

      // Total (solo texto)
      const tdTotal = el("td",{class:"right"},["$ 0"]);

      // Estado
      const tdEstado = el("td");
      const badgeEstado = el("span",{class:"badge " + (row.aplicada ? "good" : "warn")},[row.aplicada ? "Aplicada" : "Pendiente"]);
      tdEstado.appendChild(badgeEstado);

      // Acciones
      const tdAcc = el("td",{class:"center"});
      const btnAplicar = el("button",{class:"btn primary"},["Aplicar"]);
      const btnEliminar = el("button",{class:"btn danger"},["Eliminar"]);
      tdAcc.append(btnAplicar, document.createTextNode(" "), btnEliminar);

      // --- eventos que NO re-renderizan ---
      sel.addEventListener("change",()=>{
        row = updateRow(idx,{producto: sel.value});
        refreshRowUI({row, tdTotal, stockBadge, btnAplicar});
      });

      inpCant.addEventListener("input",()=>{
        row = updateRow(idx,{cantidad: inpCant.value});
        refreshRowUI({row, tdTotal, stockBadge, btnAplicar});
      });

      inpPrecio.addEventListener("input",()=>{
        row = updateRow(idx,{precio: inpPrecio.value});
        refreshRowUI({row, tdTotal, stockBadge, btnAplicar});
      });

      // Aplicar / Re-aplicar
      btnAplicar.addEventListener("click",()=>{
        row = getRows()[idx]; // recargar fresco
        const producto = row.producto;
        const cantNueva = num(row.cantidad);

        if(!producto){ alert("Selecciona un producto."); return; }
        if(cantNueva <= 0){ alert("Cantidad debe ser mayor a 0."); return; }

        // Si ya estaba aplicada => devolver stock anterior
        if(row.aplicada){
          const prevProd = row.applied_producto;
          const prevCant = num(row.applied_cantidad);
          if(prevProd && prevCant > 0){
            const back = applyInventoryDelta(prevProd, +prevCant, {
              fecha: row.fecha,
              tipo: "Devolución",
              referencia: "Venta (re-aplicación)",
              nota: "Reverso por edición de venta aplicada"
            });
            if(!back.ok){ alert(back.message || "No se pudo revertir stock anterior."); return; }
          }
        }

        // Ahora descontar nuevo
        const res = applyInventoryDelta(producto, -cantNueva, {
          fecha: row.fecha,
          tipo: "Venta",
          referencia: `Venta • ${row.cliente || "Sin cliente"}`,
          nota: "Descuento por venta aplicada"
        });

        if(!res.ok){
          // rollback (si era aplicada)
          if(row.aplicada){
            const prevProd = row.applied_producto;
            const prevCant = num(row.applied_cantidad);
            if(prevProd && prevCant > 0){
              applyInventoryDelta(prevProd, -prevCant, {fecha: row.fecha, tipo:"Venta", referencia:"Rollback", nota:"Rollback por error"});
            }
          }
          alert(res.message || "No se pudo aplicar la venta.");
          return;
        }

        // marcar aplicada
        row = updateRow(idx,{
          aplicada: true,
          applied_producto: producto,
          applied_cantidad: String(cantNueva)
        });

        badgeEstado.className = "badge good";
        badgeEstado.textContent = "Aplicada";

        alert("Venta aplicada: inventario actualizado.");
        refreshRowUI({row, tdTotal, stockBadge, btnAplicar});
      });

      // Eliminar
      btnEliminar.addEventListener("click",()=>{
        row = getRows()[idx];
        if(!confirm("¿Eliminar esta venta?")) return;

        if(row.aplicada){
          const prevProd = row.applied_producto;
          const prevCant = num(row.applied_cantidad);
          if(prevProd && prevCant > 0){
            const back = applyInventoryDelta(prevProd, +prevCant, {
              fecha: row.fecha,
              tipo: "Devolución",
              referencia: "Eliminación de venta",
              nota: "Se devuelve stock por eliminar venta aplicada"
            });
            if(!back.ok){ alert(back.message || "No se pudo devolver stock."); return; }
          }
        }

        const updated = getRows();
        updated.splice(idx, 1);
        setRows(updated);
        render(); // aquí sí re-renderiza porque cambia la cantidad de filas
      });

      // inicial UI
      refreshRowUI({row, tdTotal, stockBadge, btnAplicar});

      tr.append(tdFecha, tdCliente, tdProd, tdStock, tdCant, tdPrecio, tdTotal, tdEstado, tdAcc);
      tbody.appendChild(tr);
    });
  }

  btnAdd.addEventListener("click",()=>{
    const rows = getRows();
    rows.push(makeRow());
    setRows(rows);
    render();
  });

  search.addEventListener("input", render);

  render();
}