# Troubleshooting

- **`Connection refused`** on **`8080`**: start **`npm start`** first.
- **`503` / `cec_unavailable`**: **`cec-client`** exited or is restarting; wait a few seconds and retry.
- **`400` / `invalid_command`**: only **`as`**, **`is`**, and **`standby`** are allowed on **`/cec/command`**.
- UI shows “waiting for input” with no **`[cec]`** traffic: the TV may not be sending CEC on that HDMI path—check **HDMI-CEC / Anynet+** (Samsung: Settings → Connection → External device manager → Anynet+), input selection, and cable quality (some cables drop CEC).
- Debug: **`CEC_VERBOSE=1 npm start`**; avoid a second **`cec-client`** while the server runs.
