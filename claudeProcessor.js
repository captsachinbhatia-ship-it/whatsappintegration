// claudeProcessor.js
// Calls Claude API to extract maritime data from a single WhatsApp message,
// then normalises port names and regions before returning.

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

// ─── PORT NORMALISATION ───────────────────────────────────────────────────────
// Maps every known alias/abbreviation → { canonical port name, region }
// Add new entries here as you encounter them in your groups.

const PORT_MAP = {
    // ── Mediterranean ────────────────────────────────────────────────────────
    'CEYHAN':           { port: 'Ceyhan',           region: 'Med' },
    'CEYHAN/MED':       { port: 'Ceyhan',           region: 'Med' },
    'CEY':              { port: 'Ceyhan',           region: 'Med' },
    'AUGUSTA':          { port: 'Augusta',          region: 'Med' },
    'AUG':              { port: 'Augusta',          region: 'Med' },
    'TRIESTE':          { port: 'Trieste',          region: 'Med' },
    'LAVERA':           { port: 'Lavera',           region: 'Med' },
    'MARSEILLE':        { port: 'Marseille',        region: 'Med' },
    'GENOVA':           { port: 'Genova',           region: 'Med' },
    'GENOA':            { port: 'Genova',           region: 'Med' },
    'TARRAGONA':        { port: 'Tarragona',        region: 'Med' },
    'ALGECIRAS':        { port: 'Algeciras',        region: 'Med' },
    'BANIYAS':          { port: 'Baniyas',          region: 'Med' },
    'HAIFA':            { port: 'Haifa',            region: 'Med' },
    'ALEXANDRIA':       { port: 'Alexandria',       region: 'Med' },
    'SKIKDA':           { port: 'Skikda',           region: 'Med' },
    'ES SIDER':         { port: 'Es Sider',         region: 'Med' },
    'RAS LANUF':        { port: 'Ras Lanuf',        region: 'Med' },
    'ZAWIA':            { port: 'Zawia',            region: 'Med' },
    'SIDI KERIR':       { port: 'Sidi Kerir',       region: 'Med' },
    'ISLE OF GRAIN':    { port: 'Isle of Grain',    region: 'UKC' },

    // ── Black Sea ────────────────────────────────────────────────────────────
    'NOVOROSSIYSK':     { port: 'Novorossiysk',     region: 'Black Sea' },
    'NOVO':             { port: 'Novorossiysk',     region: 'Black Sea' },
    'NOVORSS':          { port: 'Novorossiysk',     region: 'Black Sea' },
    'TUAPSE':           { port: 'Tuapse',           region: 'Black Sea' },
    'ODESSA':           { port: 'Odessa',           region: 'Black Sea' },
    'CONSTANTA':        { port: 'Constanta',        region: 'Black Sea' },
    'SUPSA':            { port: 'Supsa',            region: 'Black Sea' },
    'BATUMI':           { port: 'Batumi',           region: 'Black Sea' },
    'KAVKAZ':           { port: 'Kavkaz',           region: 'Black Sea' },
    'KERCH':            { port: 'Kerch',            region: 'Black Sea' },

    // ── UKC / ARA ────────────────────────────────────────────────────────────
    'ROTTERDAM':        { port: 'Rotterdam',        region: 'UKC' },
    'RDAM':             { port: 'Rotterdam',        region: 'UKC' },
    'RTM':              { port: 'Rotterdam',        region: 'UKC' },
    'AMSTERDAM':        { port: 'Amsterdam',        region: 'UKC' },
    'ARA':              { port: 'ARA',              region: 'UKC' },
    'ANTWERP':          { port: 'Antwerp',          region: 'UKC' },
    'HAMBURG':          { port: 'Hamburg',          region: 'UKC' },
    'FLUSHING':         { port: 'Flushing',         region: 'UKC' },
    'IMMINGHAM':        { port: 'Immingham',        region: 'UKC' },
    'MILFORD HAVEN':    { port: 'Milford Haven',    region: 'UKC' },
    'SULLOM VOE':       { port: 'Sullom Voe',       region: 'UKC' },
    'WILHELMSHAVEN':    { port: 'Wilhelmshaven',    region: 'UKC' },

    // ── Baltic ───────────────────────────────────────────────────────────────
    'PRIMORSK':         { port: 'Primorsk',         region: 'Baltic' },
    'UST-LUGA':         { port: 'Ust-Luga',         region: 'Baltic' },
    'UST LUGA':         { port: 'Ust-Luga',         region: 'Baltic' },
    'VENTSPILS':        { port: 'Ventspils',        region: 'Baltic' },
    'TALLINN':          { port: 'Tallinn',          region: 'Baltic' },
    'GDANSK':           { port: 'Gdansk',           region: 'Baltic' },
    'GOTHENBURG':       { port: 'Gothenburg',       region: 'Baltic' },
    'KOTKA':            { port: 'Kotka',            region: 'Baltic' },
    'HELSINKI':         { port: 'Helsinki',         region: 'Baltic' },

    // ── Arabian Gulf (AG) ────────────────────────────────────────────────────
    'FUJAIRAH':         { port: 'Fujairah',         region: 'AG' },
    'FUJ':              { port: 'Fujairah',         region: 'AG' },
    'FUJEIRA':          { port: 'Fujairah',         region: 'AG' },
    'RAS TANURA':       { port: 'Ras Tanura',       region: 'AG' },
    'RASTANURA':        { port: 'Ras Tanura',       region: 'AG' },
    'RT':               { port: 'Ras Tanura',       region: 'AG' },
    'KHARG':            { port: 'Kharg Island',     region: 'AG' },
    'KHARG ISLAND':     { port: 'Kharg Island',     region: 'AG' },
    'BASRAH':           { port: 'Basrah',           region: 'AG' },
    'MINA AL AHMADI':   { port: 'Mina Al Ahmadi',  region: 'AG' },
    'MAA':              { port: 'Mina Al Ahmadi',  region: 'AG' },
    'MINA AL FAHAL':    { port: 'Mina Al Fahal',   region: 'AG' },
    'MAF':              { port: 'Mina Al Fahal',   region: 'AG' },
    'SOHAR':            { port: 'Sohar',            region: 'AG' },
    'JEBEL ALI':        { port: 'Jebel Ali',        region: 'AG' },
    'JUBAIL':           { port: 'Jubail',           region: 'AG' },
    'YANBU':            { port: 'Yanbu',            region: 'AG' },
    'SHUAIBA':          { port: 'Shuaiba',          region: 'AG' },
    'BANDAR IMAM':      { port: 'Bandar Imam',      region: 'AG' },
    'LAVAN':            { port: 'Lavan',            region: 'AG' },
    'SIR':              { port: 'Sir',              region: 'AG' },
    'DAS ISLAND':       { port: 'Das Island',       region: 'AG' },

    // ── West Africa (WAF) ────────────────────────────────────────────────────
    'BONNY':            { port: 'Bonny',            region: 'WAF' },
    'FORCADOS':         { port: 'Forcados',         region: 'WAF' },
    'BRASS':            { port: 'Brass',            region: 'WAF' },
    'ESCRAVOS':         { port: 'Escravos',         region: 'WAF' },
    'QALHAT':           { port: 'Qalhat',           region: 'WAF' },
    'MALABO':           { port: 'Malabo',           region: 'WAF' },
    'DOBA':             { port: 'Doba',             region: 'WAF' },
    'DJENO':            { port: 'Djeno',            region: 'WAF' },
    'DAKAR':            { port: 'Dakar',            region: 'WAF' },
    'ABIDJAN':          { port: 'Abidjan',          region: 'WAF' },
    'TEMA':             { port: 'Tema',             region: 'WAF' },
    'LOMÉ':             { port: 'Lomé',             region: 'WAF' },
    'LUANDA':           { port: 'Luanda',           region: 'WAF' },

    // ── US Gulf (USG) ────────────────────────────────────────────────────────
    'HOUSTON':          { port: 'Houston',          region: 'USG' },
    'NEW ORLEANS':      { port: 'New Orleans',      region: 'USG' },
    'BEAUMONT':         { port: 'Beaumont',         region: 'USG' },
    'PORT ARTHUR':      { port: 'Port Arthur',      region: 'USG' },
    'CORPUS CHRISTI':   { port: 'Corpus Christi',   region: 'USG' },
    'TEXAS CITY':       { port: 'Texas City',       region: 'USG' },
    'LAKE CHARLES':     { port: 'Lake Charles',     region: 'USG' },
    'BATON ROUGE':      { port: 'Baton Rouge',      region: 'USG' },
    'FREEPORT':         { port: 'Freeport',         region: 'USG' },
    'ST JAMES':         { port: 'St James',         region: 'USG' },
    'PASCAGOULA':       { port: 'Pascagoula',       region: 'USG' },

    // ── US East Coast (USEC) ─────────────────────────────────────────────────
    'NEW YORK':         { port: 'New York',         region: 'USEC' },
    'PHILADELPHIA':     { port: 'Philadelphia',     region: 'USEC' },
    'BALTIMORE':        { port: 'Baltimore',        region: 'USEC' },
    'BOSTON':           { port: 'Boston',           region: 'USEC' },
    'LINDEN':           { port: 'Linden',           region: 'USEC' },

    // ── Far East ─────────────────────────────────────────────────────────────
    'SINGAPORE':        { port: 'Singapore',        region: 'Far East' },
    'SING':             { port: 'Singapore',        region: 'Far East' },
    'SGP':              { port: 'Singapore',        region: 'Far East' },
    'JAPAN':            { port: 'Japan',            region: 'Far East' },
    'CHIBA':            { port: 'Chiba',            region: 'Far East' },
    'YOKOHAMA':         { port: 'Yokohama',         region: 'Far East' },
    'KAWASAKI':         { port: 'Kawasaki',         region: 'Far East' },
    'KASHIMA':          { port: 'Kashima',          region: 'Far East' },
    'KOREA':            { port: 'Korea',            region: 'Far East' },
    'YEOSU':            { port: 'Yeosu',            region: 'Far East' },
    'ULSAN':            { port: 'Ulsan',            region: 'Far East' },
    'ONSAN':            { port: 'Onsan',            region: 'Far East' },
    'TAIWAN':           { port: 'Taiwan',           region: 'Far East' },
    'KAOHSIUNG':        { port: 'Kaohsiung',        region: 'Far East' },
    'MAILIAO':          { port: 'Mailiao',          region: 'Far East' },
    'CHINA':            { port: 'China',            region: 'Far East' },
    'QINGDAO':          { port: 'Qingdao',          region: 'Far East' },
    'TIANJIN':          { port: 'Tianjin',          region: 'Far East' },
    'NINGBO':           { port: 'Ningbo',           region: 'Far East' },
    'SHANGHAI':         { port: 'Shanghai',         region: 'Far East' },
    'ZHOUSHAN':         { port: 'Zhoushan',         region: 'Far East' },
    'HONG KONG':        { port: 'Hong Kong',        region: 'Far East' },
    'HK':               { port: 'Hong Kong',        region: 'Far East' },
    'THAILAND':         { port: 'Thailand',         region: 'Far East' },
    'MAP TA PHUT':      { port: 'Map Ta Phut',      region: 'Far East' },
    'SRIRACHA':         { port: 'Sriracha',         region: 'Far East' },

    // ── India ────────────────────────────────────────────────────────────────
    'MUMBAI':           { port: 'Mumbai',           region: 'India' },
    'SIKKA':            { port: 'Sikka',            region: 'India' },
    'VADINAR':          { port: 'Vadinar',          region: 'India' },
    'KANDLA':           { port: 'Kandla',           region: 'India' },
    'MUNDRA':           { port: 'Mundra',           region: 'India' },
    'COCHIN':           { port: 'Cochin',           region: 'India' },
    'KOCHI':            { port: 'Cochin',           region: 'India' },
    'MANGALORE':        { port: 'Mangalore',        region: 'India' },
    'CHENNAI':          { port: 'Chennai',          region: 'India' },
    'VIZAG':            { port: 'Vizag',            region: 'India' },
    'PARADIP':          { port: 'Paradip',          region: 'India' },
    'HALDIA':           { port: 'Haldia',           region: 'India' },

    // ── Caribbean / Latin America ────────────────────────────────────────────
    'JOSE':             { port: 'Jose',             region: 'Caribbean' },
    'AMUAY':            { port: 'Amuay',            region: 'Caribbean' },
    'CURACAO':          { port: 'Curacao',          region: 'Caribbean' },
    'ARUBA':            { port: 'Aruba',            region: 'Caribbean' },
    'TRINIDAD':         { port: 'Trinidad',         region: 'Caribbean' },
    'SANTOS':           { port: 'Santos',           region: 'Latin America' },
    'SAO SEBASTIAO':    { port: 'Sao Sebastiao',    region: 'Latin America' },

    // ── Region-level aliases (when no specific port is named) ────────────────
    'AG':               { port: null,               region: 'AG' },
    'ARABIAN GULF':     { port: null,               region: 'AG' },
    'PERSIAN GULF':     { port: null,               region: 'AG' },
    'GULF':             { port: null,               region: 'AG' },
    'WAF':              { port: null,               region: 'WAF' },
    'WEST AFRICA':      { port: null,               region: 'WAF' },
    'MED':              { port: null,               region: 'Med' },
    'MEDITERRANEAN':    { port: null,               region: 'Med' },
    'BS':               { port: null,               region: 'Black Sea' },
    'BLACK SEA':        { port: null,               region: 'Black Sea' },
    'UKC':              { port: null,               region: 'UKC' },
    'ARA RANGE':        { port: null,               region: 'UKC' },
    'BALTIC':           { port: null,               region: 'Baltic' },
    'USG':              { port: null,               region: 'USG' },
    'USGC':             { port: null,               region: 'USG' },
    'USEC':             { port: null,               region: 'USEC' },
    'FAR EAST':         { port: null,               region: 'Far East' },
    'FE':               { port: null,               region: 'Far East' },
    'FEAST':            { port: null,               region: 'Far East' },
    'KOREA RANGE':      { port: null,               region: 'Far East' },
    'JAPAN RANGE':      { port: null,               region: 'Far East' },
    'NORTH CHINA':      { port: null,               region: 'Far East' },
    'SOUTH CHINA':      { port: null,               region: 'Far East' },
};

/**
 * Normalise a port/region string from Claude's output.
 * Returns { port, region } with canonical values.
 * If no match found, returns original values unchanged.
 */
function normalisePort(rawPort, rawRegion) {
    if (!rawPort) return { port: rawPort, region: rawRegion };

    // Handle multi-port strings like "Taiwan and North China, Korea range"
    // Split by common delimiters and normalise each part
    const parts = rawPort.toUpperCase().split(/\s*(?:AND|\/|,)\s*/);
    const normalisedPorts = [];
    let inferredRegion = rawRegion;

    for (const part of parts) {
        const key = part.trim();
        if (PORT_MAP[key]) {
            const match = PORT_MAP[key];
            if (match.port) normalisedPorts.push(match.port);
            if (!inferredRegion && match.region) inferredRegion = match.region;
            // If region not yet set, always take from first match
            if (match.region && !rawRegion) inferredRegion = match.region;
        } else {
            // No match — keep original casing (title case)
            normalisedPorts.push(part.charAt(0) + part.slice(1).toLowerCase());
        }
    }

    return {
        port:   normalisedPorts.length > 0 ? normalisedPorts.join(' / ') : rawPort,
        region: inferredRegion || rawRegion,
    };
}

/**
 * Apply normalisation to all port/region fields in the Claude result.
 */
function normaliseResult(result) {
    if (!result) return result;

    if (result.cargo_enquiry) {
        const load = normalisePort(result.cargo_enquiry.load_port, result.cargo_enquiry.load_region);
        const disch = normalisePort(result.cargo_enquiry.discharge_port, result.cargo_enquiry.discharge_region);
        result.cargo_enquiry.load_port        = load.port;
        result.cargo_enquiry.load_region      = load.region;
        result.cargo_enquiry.discharge_port   = disch.port;
        result.cargo_enquiry.discharge_region = disch.region;
    }

    if (result.vessel_position) {
        const open = normalisePort(result.vessel_position.open_port, result.vessel_position.open_region);
        result.vessel_position.open_port   = open.port;
        result.vessel_position.open_region = open.region;
    }

    if (result.rate_indication) {
        const load = normalisePort(null, result.rate_indication.load_region);
        const disch = normalisePort(null, result.rate_indication.discharge_region);
        result.rate_indication.load_region      = load.region;
        result.rate_indication.discharge_region = disch.region;
    }

    return result;
}

// ─── CLAUDE PROMPT ────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You are a maritime chartering data extraction specialist.

Analyse a single WhatsApp message from a tanker chartering group and extract structured data.

Rules:
- Only extract data that is clearly present. Never invent or guess values.
- If nothing maritime is found, return empty arrays and set message_type to "general".
- Dates should be normalised to ISO format where possible (YYYY-MM-DD).
- WS rates must be numeric (e.g. 62.5, not "WS 62.5").
- Vessel classes: VLCC, Suezmax, Aframax, LR2, LR1, MR, Panamax, Handysize, ULCC
- Cargo types: Crude, Fuel Oil, Naphtha, Gasoline, Jet, Gasoil, VGO, Lube, Chemical, LNG, LPG, CPP, DPP, Bitumen, HSFO, VLSFO
- For ports: use the raw name as it appears in the message. Normalisation is handled downstream.
- For regions: use standard abbreviations — AG, WAF, Med, Black Sea, UKC, Baltic, USG, USEC, Far East, India, Caribbean.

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

// ─── MAIN PROCESSOR ───────────────────────────────────────────────────────────

/**
 * Process a single message through Claude and return normalised maritime data.
 * @param {object} params
 * @param {string} params.text        - raw message text
 * @param {string} params.senderName  - display name of the sender
 * @param {string} params.senderPhone - sender's phone number
 * @param {string} params.groupName   - name of the WhatsApp group
 * @param {string} params.timestamp   - ISO timestamp of the message
 * @returns {Promise<object|null>}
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
        const raw  = data.content?.map(b => b.text || '').join('') || '';
        const clean = raw.replace(/```json|```/g, '').trim();
        const parsed = JSON.parse(clean);

        // ── Apply port/region normalisation before returning ──────────────
        const normalised = normaliseResult(parsed);

        return {
            ...normalised,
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

module.exports = { processMessage, normalisePort, PORT_MAP };
