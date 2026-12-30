```mermaid
flowchart LR
    U[Browser: React + TypeScript] -->|REST API + JWT Cookie| API[Node.js + Express API]
    U <-->|WebSocket: Socket.IO| WS[Live Driver Simulator]
    API --> OPT[CVRP Solver: NN + 2-Opt + Multi-Trip]
    API --> DB[(PostgreSQL)]
    WS --> DB
    OPT --> GMAPS[Google Maps Routes API / Haversine Fallback]
    U -->|Map Rendering| GMAPSJS[Google Maps JS API]
```
