---
title: "Hoard Viewer & Hoard Room"
subtitle: "3D model checker and a live 3D room stocked from game market data"
description: "Renders a 3D model from several camera angles, measures it, flags common faults and lets only clean models into a live 3D room."
pillar: "ai-mcp"
docCode: "MCP-002"
company: "agency-interregnum"
specimenId: "3d"
year: 2026
role: "Systems & Technical Artist"
impact: "Multi-angle model checks · automatic fault flags · live 3D room"
stack: ["Three.js", "Blender", "TypeScript"]
visibility: "private-case-study"
status: "live"
featured: true
order: 2
published: true
---

## The checker

- Loads a 3D model and renders it from several angles with the same renderer the live room uses.
- Reports size, bounds and face count.
- Flags common faults: faces turned inside out, wrong scale, objects floating off the floor, colours outside the palette.
- Moves a model into the room only when it passes every check.

## The room

A real-time 3D room where trade goods from the World of Warcraft market fill five stations: an aquarium, a tanning rack, a herb planter, an ore cart and a treasure pile.
