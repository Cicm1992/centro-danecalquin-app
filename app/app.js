
const Mod = {
  dashboard: () => mostrarDashboard(),
  finanzas: () => mostrarFinanzas(),
  ventas: () => mostrarVentas(),
  inventario: () => mostrarInventario(),
  movimientos: () => mostrarMovimientos(),
  agenda: () => mostrarAgenda(),
  excel: () => mostrarExcel()
};

const MENU_PREF_KEY = "centro_danecalquin_menu_collapsed";
let currentMod = "dashboard";

function setCrumb(text){
  const c = document.getElementById("crumb");
  if(c) c.textContent = text;
}

function renderCurrentModule(){
  Mod[currentMod]?.();
}

function openMenu(){ document.body.classList.add("menu-open"); }
function closeMenu(){ document.body.classList.remove("menu-open"); }
function toggleMenu(){
  if(window.innerWidth <= 980){
    document.body.classList.contains("menu-open") ? closeMenu() : openMenu();
    return;
  }
  const next = !document.body.classList.contains("menu-collapsed");
  document.body.classList.toggle("menu-collapsed", next);
  localStorage.setItem(MENU_PREF_KEY, next ? "1" : "0");
}

function applyMenuPreference(){
  const collapsed = localStorage.getItem(MENU_PREF_KEY) === "1";
  if(window.innerWidth > 980) document.body.classList.toggle("menu-collapsed", collapsed);
  else document.body.classList.remove("menu-collapsed");
}

function bindNavLabels(){
  document.querySelectorAll(".navbtn[data-mod]").forEach(btn=>{
    const label = btn.textContent.trim();
    btn.setAttribute("data-short", label.slice(0,4).toUpperCase());
    btn.addEventListener("click",()=>{
      const mod = btn.getAttribute("data-mod");
      currentMod = mod;
      setCrumb(label);
      renderCurrentModule();
      if(window.innerWidth <= 980) closeMenu();
    });
  });
}

function setupDataCleaner(){
  const modal = document.getElementById("dataCleanerModal");
  const btnOpen = document.getElementById("btnDataCleaner");
  const btnClose = document.getElementById("btnCloseDataCleaner");
  const btnCancel = document.getElementById("btnCancelDataCleaner");
  const btnSelectAll = document.getElementById("btnSelectAllData");
  const btnClearChecks = document.getElementById("btnClearAllDataChecks");
  const btnConfirm = document.getElementById("btnConfirmDataCleaner");
  const btnWipeAll = document.getElementById("btnWipeAllNow");
  const ids = [
    "wipe_finanzas","wipe_ventas","wipe_inventario","wipe_movimientos",
    "wipe_agenda","wipe_agenda_settings","wipe_excel_base","wipe_excel_upload"
  ];
  const boxes = ids.map(id => document.getElementById(id));

  function open(){ modal.classList.remove("hidden"); modal.setAttribute("aria-hidden","false"); }
  function close(){ modal.classList.add("hidden"); modal.setAttribute("aria-hidden","true"); }
  function selectedParts(){
    return {
      finanzas: document.getElementById("wipe_finanzas").checked,
      ventas: document.getElementById("wipe_ventas").checked,
      inventario: document.getElementById("wipe_inventario").checked,
      movimientos: document.getElementById("wipe_movimientos").checked,
      agenda: document.getElementById("wipe_agenda").checked,
      agenda_settings: document.getElementById("wipe_agenda_settings").checked,
      excel_base: document.getElementById("wipe_excel_base").checked,
      excel_upload: document.getElementById("wipe_excel_upload").checked
    };
  }

  btnOpen.addEventListener("click", ()=>{ open(); if(window.innerWidth <= 980) closeMenu(); });
  btnClose.addEventListener("click", close);
  btnCancel.addEventListener("click", close);
  modal.addEventListener("click", (e)=>{ if(e.target === modal) close(); });
  btnSelectAll.addEventListener("click", ()=> boxes.forEach(b => b.checked = true));
  btnClearChecks.addEventListener("click", ()=> boxes.forEach(b => b.checked = false));

  btnConfirm.addEventListener("click", ()=>{
    const parts = selectedParts();
    if(!Object.values(parts).some(Boolean)){
      alert("Marca al menos una opción para borrar.");
      return;
    }
    const labels = [];
    if(parts.finanzas) labels.push("Finanzas");
    if(parts.ventas) labels.push("Ventas");
    if(parts.inventario) labels.push("Inventario");
    if(parts.movimientos) labels.push("Movimientos");
    if(parts.agenda) labels.push("Agenda");
    if(parts.agenda_settings) labels.push("Configuración de agenda");
    if(parts.excel_base) labels.push("Excel base (vista completa)");
    if(parts.excel_upload) labels.push("Excel cargado (vista)");
    if(!confirm(`Se borrará: ${labels.join(", ")}. ¿Continuar?`)) return;
    Storage.wipeSelected(parts);
    close();
    renderCurrentModule();
    alert("Datos eliminados correctamente. Si borraste Excel (vista), esa sección quedará vacía hasta que subas otro archivo o importes datos.");
  });

  btnWipeAll.addEventListener("click", ()=>{
    if(!confirm("Esto borrará toda la base de datos local de la app, incluido Excel (vista). ¿Deseas continuar?")) return;
    Storage.resetAll();
    boxes.forEach(b => b.checked = false);
    close();
    renderCurrentModule();
    alert("Toda la base de datos local fue eliminada.");
  });

  document.addEventListener("keydown", (e)=>{
    if(e.key === "Escape" && !modal.classList.contains("hidden")) close();
  });
}

document.getElementById("btnCollapseMenu").addEventListener("click", toggleMenu);
document.getElementById("btnOpenMenu").addEventListener("click", openMenu);
document.getElementById("mobileBackdrop").addEventListener("click", closeMenu);
window.addEventListener("resize", ()=>{
  if(window.innerWidth > 980) closeMenu();
  applyMenuPreference();
});

bindNavLabels();
applyMenuPreference();
setupDataCleaner();

document.getElementById("btnExportExcel").addEventListener("click",()=>exportarExcel());
document.getElementById("btnExportPDF").addEventListener("click",()=>exportarPDF());
document.getElementById("btnExport").addEventListener("click",()=>Storage.exportJSON());

document.getElementById("btnImport").addEventListener("click",()=>{
  document.getElementById("fileImport").click();
});

document.getElementById("fileImport").addEventListener("change", async (e)=>{
  const f = e.target.files?.[0];
  if(!f) return;
  await Storage.importJSON(f);
  renderCurrentModule();
  alert("Importación lista. La vista actual fue actualizada.");
});

setCrumb("Dashboard");
renderCurrentModule();
