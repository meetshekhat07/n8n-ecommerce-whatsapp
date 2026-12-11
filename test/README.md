# Local test setup

Runs everything on one PC with Docker: the MeetMage Magento test store (`mm-*` containers, network
`mm-net`), n8n and a fake WhatsApp API. No Meta account needed.

```bash
# fake WhatsApp Cloud API on :8090 (records what n8n sends)
docker run -d --name mm-wa-mock --network mm-net -p 8090:8090 -v "$PWD/test:/app:ro" node:22-alpine node /app/wa-mock.mjs

# n8n on :5678
docker run -d --name mm-n8n --network mm-net -p 5678:5678 -v mm-n8n:/home/node/.n8n \
  -e GENERIC_TIMEZONE=Asia/Kolkata -e N8N_SECURE_COOKIE=false n8nio/n8n:3.5.6
```

Create the n8n owner and an API key (Settings → n8n API), then:

```bash
node build.mjs
MAGENTO_TOKEN=<admin or integration token> node test/deploy-local.mjs <file-with-api-key>
```

`deploy-local.mjs` points the Settings node at `http://mm-web` and the mock, sets cart reminders on with a
2-minute delay, creates the three credentials (app secret `test-app-secret`) and activates the workflow.

| Test | Command |
|---|---|
| COD order | `bash test/magento-order.sh cashondelivery 9825011111 Anjali` |
| Prepaid-style order | `bash test/magento-order.sh checkmo 9825022222 Karan` |
| Abandoned cart | `bash test/magento-order.sh cart 9825044444 Neha` |
| Customer taps Confirm | `node test/send-event.mjs button 919825011111 COD_CONFIRM:000000004` |
| Customer taps Cancel | `node test/send-event.mjs button 919825011111 COD_CANCEL:000000004` |
| STOP / START | `node test/send-event.mjs text 919825011111 STOP` |
| Forged request | add `--bad-signature` |
| Meta's webhook check | `curl "localhost:5678/webhook/store-whatsapp?hub.mode=subscribe&hub.verify_token=test-verify-token&hub.challenge=1"` |
| What was sent | `curl localhost:8090/_log` |
| What a run did | `node test/exec.mjs <api-key-file> latest` |

Results on 2026-12-11 (Magento 2.4.9, n8n 3.5.6): first run sent nothing; COD order got the Confirm/Cancel
template and an order note; other order got the confirmation; an invalid phone number was skipped;
Confirm added the note and replied; a second tap replied "already updated"; a tap from another number
and a forged signature did nothing; Cancel cancelled the order; a shipment with tracking sent the
shipping message; an idle cart got one reminder; the number that sent STOP got none.
