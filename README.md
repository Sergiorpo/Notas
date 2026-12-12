# MIS NOTAS v2.0

<p align="center">
  <img src="ICON.png" alt="Logo MIS NOTAS v2.0" width="96" height="96">
</p>

**Base de conocimiento técnica 100 % local, offline, modular y extensible** para organizar apuntes de **Programación, SAP, EDI (EDIFACT/EANCOM) y Redes** directamente desde tu equipo y sincronizable de forma segura con **OneDrive** (o cualquier carpeta local).

> Sin servidores · Sin cuentas ni nube obligatoria · Sin dependencias externas ni CDNs · Compatible con doble clic (`file://`) en **Microsoft Edge** y **Google Chrome**.

---

## Inicio rápido (10 segundos)

1. Descarga o clona este repositorio en tu PC.
2. Haz doble clic en **`index.html`** (o en **`Start.vbs`** en Windows para abrirlo como aplicación de escritorio con ventana propia).
3. Pulsa **Conectar carpeta de datos** y elige una carpeta local (por ejemplo dentro de tu **OneDrive**) para guardar cada nota como un archivo `.json` independiente.

---

## Características principales

- **Interfaz moderna de 3 paneles**: navegación por vistas/categorías, listado con buscador instantáneo y editor avanzado.
- **Editor inteligente CodeMirror 6 offline**:
  - 3 modos: **Texto normal**, **Código** (JavaScript, Python, PowerShell, HTML, CSS, SQL, JSON, XML, YAML y Bash con auto-detección) y **EDI**.
  - Numeración de líneas, búsqueda y reemplazo (`Ctrl+F` / `Ctrl+H`), deshacer/rehacer preservado, ajuste de línea, botón **Copiar** (selección o nota completa) y **Descargar archivo** con su extensión real (`.ps1`, `.sql`, `.edi`, `.py`, etc.).
- **Resaltador especializado EDIFACT / EANCOM**:
  - Detecta dinámicamente el segmento `UNA` y respeta separadores personalizados y carácter de escape `?` sin alterar jamás el texto original.
  - Identifica visualmente el tipo de documento desde `UNH` (`ORDERS`, `ORDRSP`, `INVOIC`, `DESADV`, `RECADV`, etc.).
- **Almacenamiento seguro para OneDrive + IndexedDB**:
  - Guarda `configuracion.json`, `categorias.json`, `notas/<id>.json` (un fichero por nota) y `backups/`.
  - **Control de conflictos**: si un archivo cambió externamente en disco antes de guardar, no sobrescribe el original y guarda una copia `*_conflicto_*.json` avisando en la UI.
  - Autoguardado con debounce configurable (800 ms por defecto), guardado manual (`Ctrl+S`), cola de reintentos ante bloqueos de OneDrive y espejo local en `MisNotasRecoveryDB`.
- **Módulos y Plantillas técnicas**:
  - Módulo **SAP** integrado con 3 plantillas: *Incidencia SAP*, *Transacción SAP* y *Roles y permisos SAP*.
  - Plantillas base para **EDI** (`ORDERS`, `INVOIC`, `DESADV`, `ORDRSP`), **Redes** (`VLAN`, `DNS`, `Dispositivos`) y **Programación** (`Script`, `Snippet`).
  - Gestor de módulos con aislamiento de fallos (`try/catch`), creación sin código e importar/exportar JSON.
- **Exportaciones 100 % offline**: **TXT**, **Markdown (`.md`)** con bloques cercados automáticos y **PDF** imprimible (`@media print`) con numeración de líneas y colores opcionales.
- **Temas extensibles por `.css`**: incluye **Claro**, **Oscuro**, **Nord** (`css/themes/nord.css`), **Sepia** (`css/themes/sepia.css`) e importación directa de cualquier fichero `.css` de tema desde **Configuración** sin modificar `themes.css`.
- **Buscador avanzado y Autodiagnóstico**: filtros combinables (vista, categoría, módulo, tipo de editor), resaltado seguro con `<mark>` y suite de pruebas de integridad ejecutable desde **Configuración**.

---

## 1. Arquitectura Modular

Todos los scripts se cargan en orden estricto mediante etiquetas `<script src="...">` clásicas bajo el namespace global único `window.MisNotas`, siguiendo una estructura interna uniforme en bloques numerados (`[00_CONTEXTO]`, `[01_SETUP_Y_VARS]`, `[02..98_LOGICA_NUMERADA]`, `[99_MAIN_Y_AUDITORIA]`).

```text
MIS_NOTAS/
├── index.html                        # Interfaz de 3 paneles + barra de estado + modales
├── Start.vbs                         # Lanzador Windows en modo app sin barra de direcciones
├── ICON.png / ICON.ico               # Icono de la aplicación y acceso directo
├── README.md                         # Documentación principal del proyecto
├── css/
│   ├── themes.css                    # Variables CSS de Tema Claro/Oscuro y colores EDI
│   ├── themes/                       # Temas externos independientes (.css)
│   │   ├── nord.css                  # Tema Nord Oscuro
│   │   └── sepia.css                 # Tema Sepia Lectura
│   ├── main.css                      # Reset base, tipografía del sistema y utilidades
│   ├── layout.css                    # Grid de 3 columnas + barra de estado inferior
│   ├── components.css                # Tarjetas, modales, filtros, badges y editor CM6
│   └── print.css                     # Hoja @media print dedicada para exportación PDF
├── core/
│   ├── events.js                     # Bus Pub/Sub desacoplado (on, once, off, emit)
│   ├── validation.js                 # Sanitización XSS y validación de esquemas JSON
│   ├── migrations.js                 # Versionado (app, notas, módulos, plantillas) + backup pre-migración
│   ├── module-api.js                 # API pública aislada para módulos externos
│   └── diagnostics.js                # Suite de autodiagnóstico ejecutable desde Configuración
├── libraries/
│   └── codemirror/
│       └── cm6-bundle.js             # Bundle local IIFE de CodeMirror 6 (window.CM6)
├── modules/
│   ├── sap/sap-module.js             # Módulo SAP (Incidencia, Transacción, Roles y permisos)
│   ├── edi/
│   │   ├── edi-parser.js             # Analizador EDIFACT/EANCOM con detección UNA y UNH
│   │   ├── edi-highlighter.js        # Resaltador visual CM6 no destructivo
│   │   └── edi-module.js             # Plantillas base ORDERS, INVOIC, DESADV y ORDRSP
│   ├── redes/redes-module.js         # Plantillas base VLAN, DNS y Dispositivos
│   └── programacion/programacion-module.js  # Plantillas base Script y Snippet
└── js/
    ├── settings.js                   # Temas (integrados/CSS externos), fuente y debounce
    ├── categories.js                 # CRUD de categorías con respaldo local
    ├── notes.js                      # Motor CRUD versionado (schemaVersion: 1) + papelera
    ├── search.js                     # Búsqueda multi-campo, filtros combinables y resaltado <mark>
    ├── storage.js                    # Dual: File System Access API + IndexedDB (MisNotasRecoveryDB)
    ├── autosave.js                   # Debounce configurable (800 ms), Ctrl+S y cola de reintentos
    ├── backup.js                     # Exportación/importación de backup completo JSON
    ├── exporters.js                  # Exportación individual a TXT, Markdown (.md) y PDF
    ├── template-manager.js           # CRUD de plantillas separadas de las notas
    ├── module-manager.js             # Gestión de módulos con aislamiento de fallos (try/catch)
    ├── editor-manager.js             # Controlador CodeMirror 6 (Texto, Código 10 langs, EDI, Copiar)
    ├── managers-ui.js                # Controlador UI de Exportación, Módulos, Plantillas y Configuración
    └── app.js                        # Orquestador de arranque
```

---

## 2. Flujo de Sincronización Segura con OneDrive

1. **Un archivo por nota**: Al conectar una carpeta local sincronizada con OneDrive (**Conectar carpeta de datos**), la app crea automáticamente `configuracion.json`, `categorias.json`, `notas/<nota-id>.json` y `backups/`.
2. **Espejo rápido en IndexedDB (`MisNotasRecoveryDB`)**: Cada cambio se guarda en paralelo en el navegador para recuperación inmediata si no hay carpeta conectada o si falla la escritura en disco.
3. **Autoguardado y reintentos**: Debounce configurable (800 ms por defecto), guardado manual inmediato con **Ctrl + S** y reintentos progresivos si OneDrive bloquea temporalmente un fichero.
4. **Protección contra sobrescrituras**: Antes de escribir `notas/<nota-id>.json`, compara `lastModified` en disco. Si hubo modificación externa, guarda `notas/<nota-id>_conflicto_<timestamp>.json` sin sobrescribir el original y notifica en la UI y en *Configuración → Conflictos detectados*.
5. **Reconexión tras cerrar el navegador**: Por seguridad de Edge/Chrome en `file://`, al reabrir la app aparece el banner superior **Reconectar carpeta** (y también existe **Recargar desde disco** para leer cambios externos al instante).

---

## 3. Cómo Añadir Nuevos Módulos o Temas sin Tocar el Núcleo

### Añadir un tema `.css` personalizado
- Abre **Configuración → Tema visual → Importar tema (.css)** y selecciona cualquier archivo `.css` que redefina las variables de `css/themes.css` (puedes tomar [css/themes/nord.css](css/themes/nord.css) o [css/themes/sepia.css](css/themes/sepia.css) como base).

### Añadir un módulo en JSON (sin programar)
1. Abre **Módulos** en el menú lateral.
2. Pulsa **+ Nuevo módulo** o **Importar JSON** con un archivo como este:

```json
{
  "id": "mod-oracle",
  "nombre": "Oracle DBA",
  "descripcion": "Consultas y procedimientos de administración Oracle.",
  "icono": "database",
  "color": "#ef4444",
  "version": "1.0.0",
  "activo": true,
  "configuracion": {},
  "cssOpcional": "",
  "plantillas": [
    {
      "id": "tpl-oracle-tablespace",
      "nombre": "Revisión Tablespace",
      "descripcion": "Consulta de ocupación de tablespaces.",
      "categoriaId": "cat-general",
      "tituloPredeterminado": "Oracle — Tablespace [Nombre]",
      "tipoEditor": "codigo",
      "lenguaje": "sql",
      "color": "#ef4444",
      "apartados": ["Instancia", "Consulta SQL", "Resultado"],
      "textoInicial": "SELECT tablespace_name, used_percent FROM dba_tablespace_usage_metrics;\n"
    }
  ]
}
```

### Añadir un módulo JS local en `modules/<tu-modulo>/`
1. Crea `modules/<tu-modulo>/<tu-modulo>-module.js` con patrón IIFE, bloques numerados `[00_CONTEXTO]`..`[99_MAIN_Y_AUDITORIA]` y registra la definición con `window.MisNotas.ModuleManager.registerBuiltinModule(def)`.
2. Añade su `<script src="..."></script>` en `index.html` justo después de `modules/programacion/programacion-module.js`.

---

## 4. Criterios de Aceptación v2.0

- [x] **100 % offline y compatible con `file://`** (Edge/Chrome, sin servidor, sin `type="module"`, sin CDNs).
- [x] **Arquitectura modular** bajo `window.MisNotas` con bloques numerados `[00_CONTEXTO]` a `[99_MAIN_Y_AUDITORIA]`.
- [x] **Seguridad XSS y validación estricta**: cero `eval`, cero `new Function`, cero `.innerHTML` con datos de usuario y resaltado de búsquedas mediante `<mark>`.
- [x] **CRUD completo de Notas y Categorías**, papelera con restauración y confirmaciones antes de borrado permanente.
- [x] **Almacenamiento OneDrive + IndexedDB** con detección de conflictos, autoguardado y backups completos JSON.
- [x] **CodeMirror 6 offline** (10 lenguajes), resaltador **EDIFACT/EANCOM** (`UNA`/`UNH`), botón **Copiar** y descarga de fragmentos.
- [x] **Exportaciones TXT, Markdown y PDF**, **Módulo SAP**, plantillas base, **temas externos `.css`** y **autodiagnóstico** integrado.
