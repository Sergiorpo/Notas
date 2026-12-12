/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: modules/edi/edi-module.js
 * Descripción: Módulo técnico EDI (EDIFACT / EANCOM) con plantillas base para
 *              ORDERS, INVOIC, DESADV y ORDRSP listas para el resaltador EDI.
 * Responsabilidades:
 *   - Definir las 4 plantillas base de mensajes EDIFACT/EANCOM.
 *   - Registrar el módulo EDI en `window.MisNotas.ModuleManager`.
 * Dependencias internas:
 *   - window.MisNotas.ModuleManager
 * Namespace destino: window.MisNotas.EdiModule
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'EdiModule';

  /* ==========================================================================
   * [02_PLANTILLAS_BASE_EDI]
   * ========================================================================== */

  /* [02.1_DEFINICION_DE_PLANTILLAS] */
  var EDI_TEMPLATES = [
    {
      id: 'tpl-edi-orders',
      nombre: 'EDI ORDERS (Pedido)',
      descripcion: 'Estructura base EDIFACT ORDERS D96A para pedidos de compra.',
      moduloId: 'mod-edi',
      categoriaId: 'cat-edi',
      tituloPredeterminado: 'EDI ORDERS — [Referencia pedido]',
      tipoEditor: 'edi',
      lenguaje: 'edifact',
      color: '#8b5cf6',
      apartados: ['UNB', 'UNH', 'BGM', 'DTM', 'NAD', 'LIN', 'QTY', 'PRI', 'UNT', 'UNZ'],
      textoInicial:
        'UNA:+.? \'\n' +
        'UNB+UNOC:3+8412345000011:14+8412345000099:14+261212:1000+000001\'\n' +
        'UNH+1+ORDERS:D:96A:UN:EAN008\'\n' +
        'BGM+220+PED-2026-0001+9\'\n' +
        'DTM+137:20261212:102\'\n' +
        'DTM+2:20261215:102\'\n' +
        'NAD+BY+8412345000011::9\'\n' +
        'NAD+SU+8412345000099::9\'\n' +
        'NAD+DP+8412345000028::9\'\n' +
        'LIN+1++8400000123456:EN\'\n' +
        'QTY+21:12:PCE\'\n' +
        'PRI+AAA:10.50\'\n' +
        'UNS+S\'\n' +
        'UNT+12+1\'\n' +
        'UNZ+1+000001\'\n'
    },
    {
      id: 'tpl-edi-invoic',
      nombre: 'EDI INVOIC (Factura)',
      descripcion: 'Estructura base EDIFACT INVOIC D96A para facturación electrónica.',
      moduloId: 'mod-edi',
      categoriaId: 'cat-edi',
      tituloPredeterminado: 'EDI INVOIC — [Número factura]',
      tipoEditor: 'edi',
      lenguaje: 'edifact',
      color: '#7c3aed',
      apartados: ['UNB', 'UNH', 'BGM', 'DTM', 'NAD', 'LIN', 'QTY', 'PRI', 'TAX', 'MOA', 'UNT', 'UNZ'],
      textoInicial:
        'UNA:+.? \'\n' +
        'UNB+UNOC:3+8412345000099:14+8412345000011:14+261212:1100+000002\'\n' +
        'UNH+1+INVOIC:D:96A:UN:EAN008\'\n' +
        'BGM+380+FAC-2026-0001+9\'\n' +
        'DTM+137:20261212:102\'\n' +
        'NAD+SU+8412345000099::9\'\n' +
        'NAD+BY+8412345000011::9\'\n' +
        'CUX+2:EUR:4\'\n' +
        'LIN+1++8400000123456:EN\'\n' +
        'QTY+47:12:PCE\'\n' +
        'MOA+203:126.00\'\n' +
        'PRI+AAA:10.50\'\n' +
        'TAX+7+VAT+++:::21\'\n' +
        'UNS+S\'\n' +
        'MOA+77:152.46\'\n' +
        'UNT+14+1\'\n' +
        'UNZ+1+000002\'\n'
    },
    {
      id: 'tpl-edi-desadv',
      nombre: 'EDI DESADV (Albarán)',
      descripcion: 'Estructura base EDIFACT DESADV D96A para aviso de expedición.',
      moduloId: 'mod-edi',
      categoriaId: 'cat-edi',
      tituloPredeterminado: 'EDI DESADV — [Número albarán]',
      tipoEditor: 'edi',
      lenguaje: 'edifact',
      color: '#6d28d9',
      apartados: ['UNB', 'UNH', 'BGM', 'DTM', 'NAD', 'CPS', 'PAC', 'LIN', 'QTY', 'UNT', 'UNZ'],
      textoInicial:
        'UNA:+.? \'\n' +
        'UNB+UNOC:3+8412345000099:14+8412345000011:14+261212:1200+000003\'\n' +
        'UNH+1+DESADV:D:96A:UN:EAN005\'\n' +
        'BGM+351+ALB-2026-0001+9\'\n' +
        'DTM+137:20261212:102\'\n' +
        'DTM+11:20261212:102\'\n' +
        'NAD+SU+8412345000099::9\'\n' +
        'NAD+DP+8412345000028::9\'\n' +
        'CPS+1\'\n' +
        'PAC+1++201\'\n' +
        'LIN+1++8400000123456:EN\'\n' +
        'QTY+12:12:PCE\'\n' +
        'UNT+11+1\'\n' +
        'UNZ+1+000003\'\n'
    },
    {
      id: 'tpl-edi-ordrsp',
      nombre: 'EDI ORDRSP (Respuesta pedido)',
      descripcion: 'Estructura base EDIFACT ORDRSP D96A para confirmación de pedido.',
      moduloId: 'mod-edi',
      categoriaId: 'cat-edi',
      tituloPredeterminado: 'EDI ORDRSP — [Referencia respuesta]',
      tipoEditor: 'edi',
      lenguaje: 'edifact',
      color: '#5b21b6',
      apartados: ['UNB', 'UNH', 'BGM', 'DTM', 'RFF', 'NAD', 'LIN', 'QTY', 'UNT', 'UNZ'],
      textoInicial:
        'UNA:+.? \'\n' +
        'UNB+UNOC:3+8412345000099:14+8412345000011:14+261212:1230+000004\'\n' +
        'UNH+1+ORDRSP:D:96A:UN:EAN005\'\n' +
        'BGM+231+RSP-2026-0001+29\'\n' +
        'DTM+137:20261212:102\'\n' +
        'RFF+ON:PED-2026-0001\'\n' +
        'NAD+SU+8412345000099::9\'\n' +
        'NAD+BY+8412345000011::9\'\n' +
        'LIN+1+5+8400000123456:EN\'\n' +
        'QTY+21:12:PCE\'\n' +
        'UNT+9+1\'\n' +
        'UNZ+1+000004\'\n'
    }
  ];

  /* [02.2_DEFINICION_MODULO_EDI] */
  var EDI_MODULE_DEF = {
    id: 'mod-edi',
    nombre: 'EDI (EDIFACT / EANCOM)',
    descripcion: 'Resaltador EDIFACT dinámico con detección UNA/UNH y plantillas ORDERS, INVOIC, DESADV y ORDRSP.',
    icono: 'swap',
    color: '#8b5cf6',
    version: '1.0.0',
    activo: true,
    configuracion: {
      estandar: 'EDIFACT D96A / EANCOM'
    },
    plantillas: EDI_TEMPLATES,
    cssOpcional: ''
  };

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      definition: EDI_MODULE_DEF
    });

    if (global[NAMESPACE_KEY].ModuleManager) {
      global[NAMESPACE_KEY].ModuleManager.registerBuiltinModule(EDI_MODULE_DEF);
    }
  } catch (initError) {
    console.error('[MisNotas.EdiModule] Error al registrar el módulo EDI:', initError);
  }
})(window);
