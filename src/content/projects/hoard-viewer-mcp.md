---
title: "Hoard Viewer MCP & Hoard Room"
subtitle: "Multimodal 3D visual-QA MCP server giving coding agents eyes on Three.js asset pipelines"
description: "Headless Three.js rendering MCP server inside Chrome/Edge that lets AI agents inspect .glb/.gltf geometry from arbitrary camera angles, run automated style checks, and gate model promotion into a live 3D room."
pillar: "ai-mcp"
docCode: "MCP-002"
company: "agency-interregnum"
specimenId: "3d"
year: 2026
role: "Systems & Technical Artist"
impact: "Automated multi-angle 3D QA via headless Three.js MCP + interactive Blizzard API 3D world"
stack: ["TypeScript", "MCP", "Three.js", "Headless Chrome/Edge", "Blender MCP", "Blizzard API"]
visibility: "private-case-study"
status: "live"
featured: true
order: 2
published: true
---

## The Problem

AI coding agents can generate Blender Python scripts and export `.glb`/`.gltf` assets, but without visual feedback they ship inverted normals, broken scale, floating props, and off-palette shaders. Manual human inspection breaks the iteration loop.

## Architecture

I split the system into two tightly integrated repositories:

1. **`hoard-viewer-mcp` (Agent Visual QA Server):**
   - Exposes MCP tools for listing `.glb`/`.gltf` exports, reading polygon/bounds telemetry, rendering multi-angle views using **Three.js inside headless Chrome/Edge** (matching the exact production renderer), and running automated style-gate tests.
   - Implements a gated promotion tool (`viewer_ship_model`) that copies passing models directly into the runtime app repository.
2. **`hoard-room` (Interactive Ambient 3D Runtime):**
   - Real-time Three.js interactive environment wired to the Blizzard API where trade goods dynamically populate physical stations (aquarium, tanning rack, herb planter, ore cart, and hoard pile).
   - Paired with a 10-session engineering walkthrough documenting the full Blender MCP → Visual QA → WebGL shipping pipeline.

## Why It Matters for FDE Work

Demonstrates closed-loop **multimodal verification for AI agents**—giving models deterministic telemetry and visual feedback in the exact production rendering environment before promoting artifacts.
