
const Storage = (() => {
  const KEY = "organiza_emprende_v2";

  const defaultDB = {
    finanzas: [],
    ventas: [],
    inventario: [],
    agenda: [],
    agenda_settings: {},
    movimientos: [],
    excel_edits: {},
    excel_builtin_cleared: false,
    excel_uploaded_snapshot: null,
    excel_uploaded_name: "",
    excel_uploaded_edits: {}
  };

  function cloneDefault(){
    return JSON.parse(JSON.stringify(defaultDB));
  }

  function load(){
    try{
      const raw = localStorage.getItem(KEY);
      if(!raw) return cloneDefault();
      const parsed = JSON.parse(raw);
      return {...cloneDefault(), ...parsed};
    }catch(e){
      return cloneDefault();
    }
  }

  function save(db){
    localStorage.setItem(KEY, JSON.stringify(db));
  }

  function exportJSON(){
    const db = load();
    const blob = new Blob([JSON.stringify(db, null, 2)], {type:"application/json"});
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "organiza_emprende_backup.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function importJSON(file){
    const text = await file.text();
    const parsed = JSON.parse(text);
    const merged = {...cloneDefault(), ...parsed};
    save(merged);
    return merged;
  }

  function resetAll(){
    save(cloneDefault());
    SaveStatus.dirty();
  }

  function wipeSelected(parts){
    const db = load();
    if(parts.finanzas) db.finanzas = [];
    if(parts.ventas) db.ventas = [];
    if(parts.inventario) db.inventario = [];
    if(parts.movimientos) db.movimientos = [];
    if(parts.agenda) db.agenda = [];
    if(parts.agenda_settings) db.agenda_settings = {};
    if(parts.excel_base){
      db.excel_edits = {};
      db.excel_builtin_cleared = true;
    }
    if(parts.excel_upload){
      db.excel_uploaded_snapshot = null;
      db.excel_uploaded_name = "";
      db.excel_uploaded_edits = {};
    }
    save(db);
    SaveStatus.dirty();
  }

  return { load, save, exportJSON, importJSON, resetAll, wipeSelected };
})();

const SaveStatus = (() => {
  let t = null;
  function set(text){ const el = document.getElementById("saveStatus"); if(el) el.textContent = text; }
  function dirty(){
    set("Guardando…");
    if(t) clearTimeout(t);
    t = setTimeout(()=>set("Guardado"), 350);
  }
  return { dirty, set };
})();
