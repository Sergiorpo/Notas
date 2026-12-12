/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: modules/programacion/programacion-module.js
 * Descripción: Módulo técnico de Programación con plantillas base para Script
 *              y Snippet listas para el editor CodeMirror 6.
 * Responsabilidades:
 *   - Definir las plantillas base Script y Snippet.
 *   - Registrar el módulo Programación en `window.MisNotas.ModuleManager`.
 * Dependencias internas:
 *   - window.MisNotas.ModuleManager
 * Namespace destino: window.MisNotas.ProgramacionModule
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'ProgramacionModule';

  /* ==========================================================================
   * [02_PLANTILLAS_BASE_PROGRAMACION]
   * ========================================================================== */

  /* [02.1_DEFINICION_DE_PLANTILLAS] */
  var PROG_TEMPLATES = [
    {
      id: 'tpl-prog-script',
      nombre: 'Programación — Script',
      descripcion: 'Plantilla de script automatizado (PowerShell por defecto, editable a Bash/Python/SQL).',
      moduloId: 'mod-programacion',
      categoriaId: 'cat-programacion',
      tituloPredeterminado: 'Script — [Nombre de la tarea]',
      tipoEditor: 'codigo',
      lenguaje: 'powershell',
      color: '#2563eb',
      apartados: ['Objetivo', 'Parámetros', 'Código principal', 'Control de errores'],
      textoInicial:
        '<#\n' +
        '  Script: [Nombre]\n' +
        '  Objetivo: [Descripción breve]\n' +
        '  Autor / Fecha:\n' +
        '#>\n\n' +
        'param(\n' +
        '    [string]$RutaOrigen = "."\n' +
        ')\n\n' +
        'try {\n' +
        '    Write-Output "Iniciando proceso en $RutaOrigen..."\n' +
        '} catch {\n' +
        '    Write-Error "Error en ejecución: $_"\n' +
        '}\n'
    },
    {
      id: 'tpl-prog-snippet',
      nombre: 'Programación — Snippet',
      descripcion: 'Fragmento reutilizable de código con resaltado de sintaxis.',
      moduloId: 'mod-programacion',
      categoriaId: 'cat-programacion',
      tituloPredeterminado: 'Snippet — [Función / Utilidad]',
      tipoEditor: 'codigo',
      lenguaje: 'javascript',
      color: '#1d4ed8',
      apartados: ['Descripción', 'Código', 'Ejemplo de uso'],
      textoInicial:
        '/**\n' +
        ' * Snippet: [Nombre]\n' +
        ' * Uso: [Ejemplo rápido]\n' +
        ' */\n' +
        'function ejemploUtilidad(entrada) {\n' +
        '  return entrada;\n' +
        '}\n'
    }
  ];

  /* [02.2_DEFINICION_MODULO_PROGRAMACION] */
  var PROG_MODULE_DEF = {
    id: 'mod-programacion',
    nombre: 'Programación',
    descripcion: 'Plantillas de scripts y snippets reutilizables para PowerShell, JavaScript, Python, SQL y Bash.',
    icono: 'code',
    color: '#2563eb',
    version: '1.0.0',
    activo: true,
    configuracion: {},
    plantillas: PROG_TEMPLATES,
    cssOpcional: ''
  };

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      definition: PROG_MODULE_DEF
    });

    if (global[NAMESPACE_KEY].ModuleManager) {
      global[NAMESPACE_KEY].ModuleManager.registerBuiltinModule(PROG_MODULE_DEF);
    }
  } catch (initError) {
    console.error('[MisNotas.ProgramacionModule] Error al registrar el módulo Programación:', initError);
  }
})(window);
