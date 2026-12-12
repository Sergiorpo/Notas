/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: modules/sap/sap-module.js
 * Descripción: Módulo técnico SAP para MIS NOTAS v2.0. Registra el módulo SAP
 *              y sus 3 plantillas predeterminadas exactas (Incidencia SAP,
 *              Transacción SAP y Roles y permisos SAP) en `ModuleManager`.
 * Responsabilidades:
 *   - Definir la metadata, configuración y plantillas estructuradas de SAP.
 *   - Registrarse en `window.MisNotas.ModuleManager` durante el arranque.
 * Dependencias internas:
 *   - window.MisNotas.ModuleManager
 * Namespace destino: window.MisNotas.SapModule
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'SapModule';

  /* ==========================================================================
   * [02_PLANTILLAS_PREDETERMINADAS_SAP]
   * ========================================================================== */

  /* [02.1_DEFINICION_DE_PLANTILLAS] */
  var SAP_TEMPLATES = [
    {
      id: 'tpl-sap-incidencia',
      nombre: 'Incidencia SAP',
      descripcion: 'Registro estructurado de incidencias SAP con entorno, transacción, reproducción y solución.',
      moduloId: 'mod-sap',
      categoriaId: 'cat-sap',
      tituloPredeterminado: 'Incidencia SAP — [Resumen breve]',
      tipoEditor: 'texto',
      lenguaje: '',
      color: '#0ea5e9',
      apartados: [
        'Módulo SAP',
        'Entorno (PRD/QAS/DEV)',
        'Transacción',
        'Descripción del problema',
        'Pasos para reproducir',
        'Solución',
        'Observaciones'
      ],
      textoInicial:
        '## Módulo SAP\n' +
        '(Ej. SD, MM, FI, CO, BASIS, BC-MID-ALE)\n\n' +
        '## Entorno (PRD/QAS/DEV)\n' +
        'PRD / QAS / DEV — Mandante: \n\n' +
        '## Transacción\n' +
        '(Ej. WE02, VA03, MIRO, ST22)\n\n' +
        '## Descripción del problema\n' +
        '\n\n' +
        '## Pasos para reproducir\n' +
        '1. \n' +
        '2. \n\n' +
        '## Solución\n' +
        '\n\n' +
        '## Observaciones\n' +
        'Ticket / Orden de transporte: \n'
    },
    {
      id: 'tpl-sap-transaccion',
      nombre: 'Transacción SAP',
      descripcion: 'Ficha técnica de transacción SAP con código, módulo funcional y parámetros.',
      moduloId: 'mod-sap',
      categoriaId: 'cat-sap',
      tituloPredeterminado: 'Transacción SAP — [Código]',
      tipoEditor: 'texto',
      lenguaje: '',
      color: '#0284c7',
      apartados: [
        'Código de transacción',
        'Nombre',
        'Módulo funcional',
        'Descripción',
        'Parámetros',
        'Observaciones'
      ],
      textoInicial:
        '## Código de transacción\n' +
        '(Ej. BD87, SE16N, SM59, PFCG)\n\n' +
        '## Nombre\n' +
        '\n\n' +
        '## Módulo funcional\n' +
        '(Ej. BASIS / MM / SD / FI)\n\n' +
        '## Descripción\n' +
        '\n\n' +
        '## Parámetros\n' +
        '- Variante / Selección: \n' +
        '- Valores por defecto: \n\n' +
        '## Observaciones\n' +
        '\n'
    },
    {
      id: 'tpl-sap-roles-permisos',
      nombre: 'Roles y permisos SAP',
      descripcion: 'Documentación de roles PFCG, usuarios asignados y objetos de autorización.',
      moduloId: 'mod-sap',
      categoriaId: 'cat-sap',
      tituloPredeterminado: 'Rol SAP — [Nombre del rol]',
      tipoEditor: 'texto',
      lenguaje: '',
      color: '#0369a1',
      apartados: [
        'Nombre del rol',
        'Descripción',
        'Usuarios asignados',
        'Entorno',
        'Permisos / Objetos de autorización',
        'Observaciones'
      ],
      textoInicial:
        '## Nombre del rol\n' +
        '(Ej. Z_SD_PEDIDOS_DISPLAY)\n\n' +
        '## Descripción\n' +
        '\n\n' +
        '## Usuarios asignados\n' +
        '- \n\n' +
        '## Entorno\n' +
        'DEV / QAS / PRD\n\n' +
        '## Permisos / Objetos de autorización\n' +
        '- S_TCODE: \n' +
        '- Objeto / Actividad (ACTVT): \n\n' +
        '## Observaciones\n' +
        'Aprobación / Referencia SU53: \n'
    }
  ];

  /* [02.2_DEFINICION_MODULO_SAP] */
  var SAP_MODULE_DEF = {
    id: 'mod-sap',
    nombre: 'SAP',
    descripcion: 'Gestión de incidencias SAP, catálogo de transacciones y documentación de roles y permisos.',
    icono: 'database',
    color: '#0ea5e9',
    version: '1.0.0',
    activo: true,
    configuracion: {
      entornos: ['DEV', 'QAS', 'PRD']
    },
    plantillas: SAP_TEMPLATES,
    cssOpcional: ''
  };

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      definition: SAP_MODULE_DEF
    });

    if (global[NAMESPACE_KEY].ModuleManager) {
      global[NAMESPACE_KEY].ModuleManager.registerBuiltinModule(SAP_MODULE_DEF);
    }
  } catch (initError) {
    console.error('[MisNotas.SapModule] Error al registrar el módulo SAP:', initError);
  }
})(window);
