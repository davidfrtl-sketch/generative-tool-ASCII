# ASCII Generator

> Herramienta generativa que convierte animaciones Lottie/SVG en ASCII art en vivo, embebible en WordPress.

## Estado del proyecto

**Fase actual:** Diseño aprobado. Listo para escribir plan de implementación.

**Fecha de inicio:** 2026-04-25

## Documentación

- [[CLAUDE.md]] — contexto completo para retomar el proyecto en cualquier sesión de Claude Code
- [[docs/specs/2026-04-25-ascii-generative-tool-design|Spec de diseño]] — arquitectura aprobada
- [[mockup.html]] — referencia visual del Studio (abrir en browser)

## Estructura

```
ASCII Generator/
├── CLAUDE.md          ← contexto para Claude Code
├── README.md          ← este archivo (índice Obsidian)
├── mockup.html        ← mockup visual del Studio
└── docs/
    └── specs/
        └── 2026-04-25-ascii-generative-tool-design.md
```

Cuando arranque la implementación, se agregan:
```
├── packages/
│   ├── core/      ← motor ASCII (TS puro, zero deps)
│   ├── studio/    ← editor con diales
│   └── player/    ← runtime para WordPress
└── package.json
```

## Decisiones clave

- **Stack:** Vite + vanilla TypeScript
- **Lenguaje visual:** Teenage Engineering × Braun × Apple
- **Controles:** solo diales rotativos
- **Output principal:** runtime en vivo embebible (`ascii-player.js` ≤200 KB gz)
- **Output secundario:** export a MP4/GIF vía `ffmpeg-wasm`
- **Sin servidor:** todo client-side

## Próximos pasos

1. Abrir esta carpeta en VS Code
2. Lanzar Claude Code desde aquí
3. Pedirle que cree el plan de implementación (skill `superpowers:writing-plans`)
4. Ejecutar el plan paso a paso

## Tags

#proyecto #activo #generative #ascii #wordpress #frontend
