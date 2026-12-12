/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: modules/redes/redes-module.js
 * Descripción: Módulo técnico de Redes con plantillas base para VLAN, DNS y
 *              Dispositivos de red.
 * Responsabilidades:
 *   - Definir las 3 plantillas base de redes (VLAN, DNS, Dispositivos).
 *   - Registrar el módulo Redes en `window.MisNotas.ModuleManager`.
 * Dependencias internas:
 *   - window.MisNotas.ModuleManager
 * Namespace destino: window.MisNotas.RedesModule
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'RedesModule';

  /* ==========================================================================
   * [02_PLANTILLAS_BASE_REDES]
   * ========================================================================== */

  /* [02.1_DEFINICION_DE_PLANTILLAS] */
  var REDES_TEMPLATES = [
    {
      id: 'tpl-redes-vlan',
      nombre: 'Redes — VLAN',
      descripcion: 'Documentación de direccionamiento, gateway, trunk y políticas de VLAN.',
      moduloId: 'mod-redes',
      categoriaId: 'cat-redes',
      tituloPredeterminado: 'VLAN [ID] — [Nombre]',
      tipoEditor: 'texto',
      lenguaje: '',
      color: '#10b981',
      apartados: ['VLAN ID y Nombre', 'Subred / Máscara / Gateway', 'Rango DHCP', 'Switches / Puertos Trunk', 'Reglas Firewall / ACL', 'Observaciones'],
      textoInicial:
        '## VLAN ID y Nombre\n' +
        'ID: \nNombre: \n\n' +
        '## Subred / Máscara / Gateway\n' +
        'Red: 10.x.x.0/24\nGateway: 10.x.x.1\n\n' +
        '## Rango DHCP\n' +
        '\n\n' +
        '## Switches / Puertos Trunk\n' +
        '\n\n' +
        '## Reglas Firewall / ACL\n' +
        '\n\n' +
        '## Observaciones\n' +
        '\n'
    },
    {
      id: 'tpl-redes-dns',
      nombre: 'Redes — DNS',
      descripcion: 'Registro de zonas, entradas A/AAAA/CNAME/MX/TXT y TTL.',
      moduloId: 'mod-redes',
      categoriaId: 'cat-redes',
      tituloPredeterminado: 'DNS — [Dominio / Zona]',
      tipoEditor: 'texto',
      lenguaje: '',
      color: '#059669',
      apartados: ['Zona / Dominio', 'Servidores DNS', 'Registros (A, CNAME, MX, TXT)', 'TTL y Propagación', 'Observaciones'],
      textoInicial:
        '## Zona / Dominio\n' +
        '\n\n' +
        '## Servidores DNS\n' +
        '- Primario: \n- Secundario: \n\n' +
        '## Registros (A, CNAME, MX, TXT)\n' +
        '- Tipo | Nombre | Destino | TTL\n\n' +
        '## TTL y Propagación\n' +
        '\n\n' +
        '## Observaciones\n' +
        '\n'
    },
    {
      id: 'tpl-redes-dispositivos',
      nombre: 'Redes — Dispositivos',
      descripcion: 'Inventario técnico de routers, switches, firewalls y puntos de acceso.',
      moduloId: 'mod-redes',
      categoriaId: 'cat-redes',
      tituloPredeterminado: 'Dispositivo — [Hostname]',
      tipoEditor: 'texto',
      lenguaje: '',
      color: '#047857',
      apartados: ['Hostname y Ubicación', 'Modelo y Firmware', 'IP de gestión', 'Interfaces y Enlaces', 'Respaldo de configuración', 'Observaciones'],
      textoInicial:
        '## Hostname y Ubicación\n' +
        'Hostname: \nRack / Sala: \n\n' +
        '## Modelo y Firmware\n' +
        'Modelo: \nVersión SO / Firmware: \nNúmero de serie: \n\n' +
        '## IP de gestión\n' +
        'IP / VLAN Gestión: \nAcceso: SSH / HTTPS\n\n' +
        '## Interfaces y Enlaces\n' +
        '\n\n' +
        '## Respaldo de configuración\n' +
        'Último backup: \n\n' +
        '## Observaciones\n' +
        '\n'
    }
  ];

  /* [02.2_DEFINICION_MODULO_REDES] */
  var REDES_MODULE_DEF = {
    id: 'mod-redes',
    nombre: 'Redes',
    descripcion: 'Plantillas de infraestructura de red para documentar VLANs, zonas DNS e inventario de dispositivos.',
    icono: 'network',
    color: '#10b981',
    version: '1.0.0',
    activo: true,
    configuracion: {},
    plantillas: REDES_TEMPLATES,
    cssOpcional: ''
  };

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      definition: REDES_MODULE_DEF
    });

    if (global[NAMESPACE_KEY].ModuleManager) {
      global[NAMESPACE_KEY].ModuleManager.registerBuiltinModule(REDES_MODULE_DEF);
    }
  } catch (initError) {
    console.error('[MisNotas.RedesModule] Error al registrar el módulo Redes:', initError);
  }
})(window);
