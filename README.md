# StochastiGrid — IA + Cuadratura de Romberg

Demostración de despacho de baterías (BESS) para redes con energía renovable intermitente. Una capa estocástica
(Ornstein-Uhlenbeck y Bi-LSTM) produce curvas continuas de potencia neta; la **cuadratura de Romberg** las integra
con extrapolación de Richardson, logrando error 10⁻⁷ con 17 evaluaciones frente a 256 del método del trapecio.

## Ejecutar
```bash
npm install
npm run dev
```

El algoritmo está en `src/romberg.ts`.

---
Métodos Numéricos · UMSA · **Luis Alejandro Zeballos Quiroz** · luis.zeballos.quiroz@gmail.com
