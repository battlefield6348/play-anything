<div align="center">

# Play Anything

### Don't just read the code. Play it.

**Turn any codebase into a world you can explore, understand, and learn from.**

*A playable approach to understanding software architecture, data flows, and the decisions hidden inside a repository.*

English | [繁體中文](README.zh-TW.md)

[![Status: Concept](https://img.shields.io/badge/status-concept-blue)](#project-status)
[![Contributions Welcome](https://img.shields.io/badge/contributions-welcome-brightgreen)](#contributing)

</div>

---

> **What if understanding an unfamiliar codebase felt like exploring a game instead of reading thousands of lines of code?**

## Why Play Anything?

Reading an unfamiliar repository can be slow and exhausting.

Before making even a small change, developers often need to answer questions like:

- Where does an incoming request go?
- Which service is responsible for this feature?
- How does data move between handlers, services, queues, and databases?
- What happens when a dependency fails?
- Which parts of the system are tightly coupled, complex, or risky?
- Where should I start reading the code?

Architecture diagrams can help, but they are often incomplete or outdated. AI assistants can explain individual files, yet it's still easy to lose sight of the bigger picture.

**Play Anything explores a different interface for codebase understanding: a playable world grounded in the actual repository.**

The goal isn't to replace reading code. It's to help developers **build a mental model first**, then jump into the right code with context.

## The Vision

Imagine pasting a GitHub repository URL and entering a world generated from the project.

- **Modules become locations.** Walk through the major components of the system.
- **Dependencies become connections.** See how components communicate.
- **Requests and events become journeys.** Follow data as it passes through the application.
- **Functions and files become inspectable objects.** Open the underlying source whenever you want.
- **Potential risks become points of interest.** Investigate complex code, missing error handling, and suspicious dependencies.
- **Learning goals become quests.** Understand a feature by tracing how it works from start to finish.

The game is the interface. **Understanding the real software is the objective.**

## How It Could Work

```mermaid
flowchart TD
    A[GitHub URL or Local Repository] --> B[Repository Analysis]
    B --> C[Codebase Knowledge Graph]
    C --> D[World and Quest Generation]
    D --> E[Playable Codebase]
    E --> F[Explore Architecture]
    E --> G[Follow Data Flows]
    E --> H[Investigate Risks]
    E --> I[Open Real Source Code]
```

### 1. Explore the architecture

Start with a high-level map of the repository. Navigate between modules, learn their responsibilities, and discover the relationships between them.

### 2. Follow the data

Pick an entry point, such as an HTTP endpoint, and follow a request through middleware, business logic, persistence, and external integrations.

Where possible, inspect the input/output shapes and follow both successful and failure paths.

### 3. Learn through quests

Instead of wandering through thousands of files, choose a goal:

- *How does user authentication work?*
- *What happens when an order is created?*
- *Where does this event get published?*
- *What breaks if this service becomes unavailable?*

The world guides you to the relevant components, and every stop offers a way to open the real code.

### 4. Discover what deserves attention

Highlight findings such as high complexity, circular dependencies, missing error handling, or fragile integration boundaries.

These are **investigation leads, not automatically confirmed bugs**. Each finding should include evidence and an explanation of its limitations.

## Example: Play an Order-Processing Request

Consider a typical backend application:

```text
POST /orders
    |
    v
[API / Router]
    |
    v
[Authentication Middleware]
    |
    v
[Order Handler]
    |
    v
[Order Service] ----> [Payment Provider]
    |
    v
[Repository]
    |
    v
[Database]
```

In Play Anything, this could become an interactive quest:

**Quest: Follow an order from request to storage**

1. Enter the API gateway and inspect the incoming request.
2. Pass through authentication and authorization checks.
3. Visit the order service to understand its business rules.
4. Observe the payment integration and possible failure paths.
5. Follow the resulting database write.
6. Jump from any location to the exact file, symbol, or relevant source range.

The player should come away knowing **what the system does, how the pieces fit together, and where to read next**.

*This is an illustrative concept, not a generated game or an implemented feature.*

## Planned Experience

| Mode | What you do | What you learn |
| --- | --- | --- |
| **Explore** | Navigate a map of components and dependencies | System architecture and ownership |
| **Data Flow** | Follow requests, events, and transformations | End-to-end behavior and data movement |
| **Quest** | Complete guided investigations of real features | Where and how features work |
| **Incident** | Explore hypothetical or trace-backed failure scenarios | Failure propagation and resilience |
| **Inspect** | Jump directly to source, tests, and configuration | Verifiable technical details |

## Design Principles

### Evidence before imagination

Game visuals and metaphors can be fictional. Technical explanations must be grounded in real project evidence.

- Trace explanations back to files, symbols, configuration, tests, or runtime traces.
- Distinguish **observed facts**, **static-analysis inferences**, and **hypotheses**.
- Never present AI-generated guesses as confirmed execution behavior.

### Exploration should be faster than browsing

A game must not become an obstacle to understanding. Search, fast travel, direct navigation, and instant source links should be first-class capabilities.

### Start broad, then go deep

Begin with the architecture and the important paths. Reveal function-level details only when the developer chooses to inspect them.

### Safe by default

Analyze repositories without executing arbitrary project code by default. Treat repository content as untrusted input. Local/private-code workflows should make data handling and any AI-provider transmission explicit.

### Useful even without the game

The analysis layer should be reusable. The underlying graph and evidence should remain useful for navigation, documentation, and developer tooling.

## Initial Scope (Proposed MVP)

The first milestone should validate one core hypothesis:

> Can an interactive, source-grounded experience help a developer understand an unfamiliar backend repository faster?

**Proposed MVP:**

- [ ] Accept a public GitHub repository or local project.
- [ ] Analyze a limited set of supported languages and framework patterns.
- [ ] Identify entry points, modules, and important dependencies.
- [ ] Generate a navigable 2D project map.
- [ ] Offer a guided walkthrough for one request or feature path.
- [ ] Link every technical explanation to source evidence.
- [ ] Mark uncertain or inferred behavior clearly.
- [ ] Provide search and fast travel so gameplay never blocks navigation.

**Possible future directions:**

- Runtime trace integration (for example, OpenTelemetry).
- Message queue, background job, and event-driven workflow exploration.
- Interactive incident and failure-path scenarios.
- Change-impact exploration for pull requests.
- Shared onboarding quests for engineering teams.
- Additional languages, ecosystems, and visualization styles.

## Project Status

**Concept / early planning.**

Play Anything is currently a project vision, not a working application. The features described above are proposed capabilities, and there is no playable demo or supported installation flow yet.

Research, architecture and the development plan are in [`docs/`](docs/README.md) (Traditional Chinese with English technical terms); current progress is in [`docs/development/progress.md`](docs/development/progress.md). We will update this README with development instructions and a working demo as the implementation takes shape.

## Who Is This For?

- Developers onboarding to a new team or repository.
- Maintainers exploring a large or unfamiliar codebase.
- Engineers tracing cross-module behavior before making changes.
- Students and contributors learning how real-world software is organized.
- Teams seeking more engaging, evidence-based technical onboarding.

## Contributing

This project is at an early stage. Ideas, design feedback, prototypes, and discussions about code analysis and game-based learning are welcome.

Some open questions:

1. What is the smallest useful playable representation of a real repository?
2. How do we accurately model cross-file and cross-service data flows?
3. How can we avoid hallucinated connections and misleading explanations?
4. What gameplay mechanics actually improve understanding instead of slowing it down?
5. How should we evaluate learning outcomes against conventional code browsing?

If this idea interests you, feel free to open an issue and share your thoughts. See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow.

---

<div align="center">

**Every codebase has a story. Let's explore it.**

**Play Anything — Don't just read the code. Play it.**

</div>
