# Collegare Polar a Casa Fit

Il server (Cloudflare Worker) tiene la chiave segreta Polar e il token del tuo account, e passa all'app solo un riassunto: sonno, Nightly Recharge, passi, allenamenti. Non salva dati Polar. Risponde solo all'app e solo con la tua chiave personale.

## 1. Cloudflare (gratis)
1. Crea un account su https://dash.cloudflare.com/sign-up
2. **Workers & Pages › Create › Create Worker**, nome `casa-fit-polar`, poi **Deploy**.
3. **Edit code**: cancella tutto, incolla il contenuto di [`worker.js`](https://raw.githubusercontent.com/manlioferraioli/Casa-Fit/main/worker/worker.js) e premi **Deploy**.
4. Annota l'indirizzo del worker, tipo `https://casa-fit-polar.TUONOME.workers.dev`.
5. **Storage & Databases › KV › Create**, nome `casa-fit-store`.
6. Nel worker: **Settings › Bindings › Add › KV namespace**: nome variabile `STORE`, namespace `casa-fit-store`.

## 2. Polar (gratis)
1. Vai su https://admin.polaraccesslink.com ed entra con l'account Polar Flow.
2. Crea un client: nome `Casa Fit`, redirect URL = indirizzo del worker + `/callback`
   (es. `https://casa-fit-polar.TUONOME.workers.dev/callback`).
3. Annota **Client ID** e **Client secret**.

## 3. Segreti nel worker
Nel worker: **Settings › Variables and Secrets › Add**:
| Nome | Tipo | Valore |
| --- | --- | --- |
| `POLAR_CLIENT_ID` | Secret | Client ID di Polar |
| `POLAR_CLIENT_SECRET` | Secret | Client secret di Polar |
| `APP_KEY` | Secret | una frase lunga inventata da te (almeno 20 caratteri) |
| `ALLOWED_ORIGIN` | Text | `https://manlioferraioli.github.io` |

## 4. Nell'app
**Progressi › Polar**: incolla l'indirizzo del worker e la tua `APP_KEY`, premi **Salva**, poi **Collega account**: entri in Polar, autorizzi, e torni all'app. Premi **Aggiorna**.

Per scollegare: Polar Flow › Impostazioni › Account › servizi collegati, oppure elimina il worker.
