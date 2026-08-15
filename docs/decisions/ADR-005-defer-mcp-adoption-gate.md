# ADR-005: Defer MCP Adoption and Establish Capability Contracts

## Status
Accepted

## Date
2026-08-15

## Context
Model Context Protocol (MCP) was proposed for agentic assessment and remediation. However, building MCP servers before establishing deterministic domain capabilities and invariant gates creates unnecessary protocol coupling.

## Decision
1. Defer MCP protocol integration to a later phase (MCP-LATER).
2. First define transport-neutral domain interfaces (`inspect`, `evaluate`, `simulate`, `execute`, `verify`).
3. Allow direct invocation inside the application domain; adapt to MCP only if multi-client external interoperability is proven necessary.

## Consequences
- Prevents architectural bloat and protocol overhead during core thesis feature development.
- Keeps testing deterministic and fast.
