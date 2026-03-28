// claudeProcessor.js
// Calls Claude API to extract maritime data from a single WhatsApp message

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

const SYSTEM_PROMPT = `You are a maritime chartering data extraction specialist.

Analyse a single WhatsApp message from a tanker chartering group and extract structured data.

Rules:
- Only extract data that is clearly present. Never invent or guess values.
- If nothing maritime is found, return empty arrays and set message_type to "general".
- Dates should be normalised to ISO format where possible (YYYY-MM-DD).
- WS rates must be numeric (e.g. 62.5, not "WS 62.5").
- Vessel classes: VLCC, Suezmax, Aframax, LR2, LR1, MR, Panamax, Handysize, ULCC
- Cargo types: Crude, Fuel Oil, Naphtha, Gasoline, Jet, Gasoil, VGO, Lube, Chemical, LNG, LPG, CPP, DPP, Bitumen, HSFO, VLSFO

Respond ONLY with a valid JSON object. No markdown, no explanation, no backticks.

JSON structure:
{
  "message_type": "cargo_enquiry|fixture|vessel_position|rate_indication|negotiation|general",
  "summary": "One line plain-English summary of what this message is about",
  "cargo_enquiry": null or {
    "vessel_class": "",
    "cargo_type": "",
    "load_region": "",
    "load_port": "",
    "discharge_region": "",
    "discharge_port": "",
    "quantity_mt": null,
    "laycan_start": null,
    "laycan_end": null,
    "laycan_raw": "",
    "rate_ws": null,
    "rate_lumpsum": null,
    "charterer": "",
    "broker": "",
    "last_cargo": "",
    "coating_required": null,
    "heating_required": null,
    "status": "Enquiry|On Subjects|Fixed|Failed",
    "notes": ""
  },
  "vessel_position": null or {
    "vessel_name": "",
    "vessel_class": "",
    "open_port": "",
    "open_region": "",
    "open_date": null,
    "open_date_raw": "",
    "last_cargo": "",
    "owner": "",
    "operator": "",
    "coated": null,
    "heated": null,
    "notes": ""
  },
  "rate_indication": null or {
    "vessel_class": "",
    "route": "",
    "load_region": "",
    "discharge_region": "",
    "rate_ws": null,
    "rate_lumpsum": null,
    "tce_usd_day": null,
    "notes": ""
  },
  "contact": null or {
    "name": "",
    "company": "",
    "role": "Broker|Charterer|Owner|Operator|Trader",
    "phone": ""
  }
}`;

/**
 * Process a single message through Claude and return structured maritime data.
 * @param {object} params
 * @param {string} params.text - the raw message text
 * @param {string} params.senderName - display name of the sender
 * @param {string} params.senderPhone - sender's phone number (JID without @s.whatsapp.net)
 * @param {string} params.groupName - name of the WhatsApp group
 * @param {string} params.timestamp - ISO timestamp of the message
 * @returns {Promise<object|null>} parsed result or null on failure
 */
async function processMessage({ text, senderName, senderPhone, groupName, timestamp }) {
    if (!ANTHROPIC_API_KEY) {
        console.error('[Claude] ANTHROPIC_API_KEY not set in .env');
        return null;
    }

    const userMessage = `Group: ${groupName}
Sender: ${senderName} (${senderPhone})
Time: ${timestamp}
Message: ${text}`;

    try {
        const response = await fetch(ANTHROPIC_API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': ANTHROPIC_API_KEY,
                'anthropic-version': '2023-06-01',
            },
            body: JSON.stringify({
                model: 'claude-sonnet-4-20250514',
                max_tokens: 1000,
                system: SYSTEM_PROMPT,
                messages: [{ role: 'user', content: userMessage }],
            }),
        });

        if (!response.ok) {
            const err = await response.text();
            console.error('[Claude] API error:', err);
            return null;
        }

        const data = await response.json();
        const raw = data.content?.map(b => b.text || '').join('') || '';
        const clean = raw.replace(/```json|```/g, '').trim();
        const parsed = JSON.parse(clean);

        return {
            ...parsed,
            _meta: {
                senderName,
                senderPhone,
                groupName,
                timestamp,
                rawText: text,
            },
        };

    } catch (err) {
        console.error('[Claude] Processing failed:', err.message);
        return null;
    }
}

module.exports = { processMessage };
