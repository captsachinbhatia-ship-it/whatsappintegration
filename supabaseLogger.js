// supabaseLogger.js
// Logs processed maritime messages into your Supabase CRM tables.
// Mirrors the schema in your maritime-connect project.

/**
 * Main entry point. Pass in the supabase client and the Claude result object.
 * Automatically routes data to the right tables.
 * @param {object} supabase - your existing createClient() instance
 * @param {object} result   - output from claudeProcessor.processMessage()
 */
async function logToSupabase(supabase, result) {
    if (!result) return;

    const { _meta, message_type, summary, cargo_enquiry, vessel_position, rate_indication, contact } = result;

    // ── 1. Always log every message as an interaction ─────────────────────────
    const interactionId = await logInteraction(supabase, {
        sender_name:   _meta.senderName,
        sender_phone:  _meta.senderPhone,
        group_name:    _meta.groupName,
        message_type,
        summary,
        raw_text:      _meta.rawText,
        message_time:  _meta.timestamp,
    });

    // ── 2. Upsert contact if found ────────────────────────────────────────────
    let contactId = null;
    if (contact?.name) {
        contactId = await upsertContact(supabase, {
            ...contact,
            phone: _meta.senderPhone,
        });
    }

    // ── 3. Insert cargo enquiry / fixture ─────────────────────────────────────
    if (cargo_enquiry) {
        await insertCargoEnquiry(supabase, {
            ...cargo_enquiry,
            interaction_id: interactionId,
            contact_id:     contactId,
            source_group:   _meta.groupName,
            received_at:    _meta.timestamp,
        });
    }

    // ── 4. Insert vessel position ─────────────────────────────────────────────
    if (vessel_position) {
        await insertVesselPosition(supabase, {
            ...vessel_position,
            interaction_id: interactionId,
            contact_id:     contactId,
            source_group:   _meta.groupName,
            received_at:    _meta.timestamp,
        });
    }

    // ── 5. Insert rate indication ─────────────────────────────────────────────
    if (rate_indication) {
        await insertRateIndication(supabase, {
            ...rate_indication,
            interaction_id: interactionId,
            source_group:   _meta.groupName,
            received_at:    _meta.timestamp,
        });
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// TABLE: whatsapp_interactions  (audit log of every processed message)
// ─────────────────────────────────────────────────────────────────────────────
async function logInteraction(supabase, data) {
    const { data: row, error } = await supabase
        .from('whatsapp_interactions')
        .insert({
            sender_name:  data.sender_name,
            sender_phone: data.sender_phone,
            group_name:   data.group_name,
            message_type: data.message_type,
            summary:      data.summary,
            raw_text:     data.raw_text,
            message_time: data.message_time,
        })
        .select('id')
        .single();

    if (error) {
        console.error('[Supabase] logInteraction error:', error.message);
        return null;
    }

    console.log(`[Supabase] ✓ Interaction logged (id: ${row.id}) — ${data.message_type}`);
    return row.id;
}

// ─────────────────────────────────────────────────────────────────────────────
// TABLE: contacts  (upsert by phone number)
// ─────────────────────────────────────────────────────────────────────────────
async function upsertContact(supabase, data) {
    const { data: row, error } = await supabase
        .from('contacts')
        .upsert({
            phone:   data.phone,
            name:    data.name    || null,
            company: data.company || null,
            role:    data.role    || null,
        }, { onConflict: 'phone' })
        .select('id')
        .single();

    if (error) {
        console.error('[Supabase] upsertContact error:', error.message);
        return null;
    }

    console.log(`[Supabase] ✓ Contact upserted — ${data.name || data.phone}`);
    return row.id;
}

// ─────────────────────────────────────────────────────────────────────────────
// TABLE: cargo_enquiries
// ─────────────────────────────────────────────────────────────────────────────
async function insertCargoEnquiry(supabase, data) {
    const { error } = await supabase
        .from('cargo_enquiries')
        .insert({
            vessel_class:      data.vessel_class      || null,
            cargo_type:        data.cargo_type        || null,
            load_region:       data.load_region       || null,
            load_port:         data.load_port         || null,
            discharge_region:  data.discharge_region  || null,
            discharge_port:    data.discharge_port    || null,
            quantity_mt:       data.quantity_mt       || null,
            laycan_start:      data.laycan_start      || null,
            laycan_end:        data.laycan_end        || null,
            laycan_raw:        data.laycan_raw        || null,
            rate_ws:           data.rate_ws           || null,
            rate_lumpsum:      data.rate_lumpsum      || null,
            charterer:         data.charterer         || null,
            broker:            data.broker            || null,
            last_cargo:        data.last_cargo        || null,
            coating_required:  data.coating_required  ?? null,
            heating_required:  data.heating_required  ?? null,
            status:            data.status            || 'Enquiry',
            notes:             data.notes             || null,
            interaction_id:    data.interaction_id    || null,
            contact_id:        data.contact_id        || null,
            source_group:      data.source_group      || null,
            received_at:       data.received_at       || new Date().toISOString(),
        });

    if (error) console.error('[Supabase] insertCargoEnquiry error:', error.message);
    else console.log(`[Supabase] ✓ Cargo enquiry saved — ${data.vessel_class} ${data.load_region}→${data.discharge_region}`);
}

// ─────────────────────────────────────────────────────────────────────────────
// TABLE: vessel_positions
// ─────────────────────────────────────────────────────────────────────────────
async function insertVesselPosition(supabase, data) {
    const { error } = await supabase
        .from('vessel_positions')
        .insert({
            vessel_name:    data.vessel_name    || null,
            vessel_class:   data.vessel_class   || null,
            open_port:      data.open_port      || null,
            open_region:    data.open_region    || null,
            open_date:      data.open_date      || null,
            open_date_raw:  data.open_date_raw  || null,
            last_cargo:     data.last_cargo     || null,
            owner:          data.owner          || null,
            operator:       data.operator       || null,
            coated:         data.coated         ?? null,
            heated:         data.heated         ?? null,
            notes:          data.notes          || null,
            interaction_id: data.interaction_id || null,
            contact_id:     data.contact_id     || null,
            source_group:   data.source_group   || null,
            received_at:    data.received_at    || new Date().toISOString(),
        });

    if (error) console.error('[Supabase] insertVesselPosition error:', error.message);
    else console.log(`[Supabase] ✓ Vessel position saved — ${data.vessel_name || 'unnamed'} open ${data.open_port || data.open_region}`);
}

// ─────────────────────────────────────────────────────────────────────────────
// TABLE: rate_indications
// ─────────────────────────────────────────────────────────────────────────────
async function insertRateIndication(supabase, data) {
    const { error } = await supabase
        .from('rate_indications')
        .insert({
            vessel_class:     data.vessel_class     || null,
            route:            data.route            || null,
            load_region:      data.load_region      || null,
            discharge_region: data.discharge_region || null,
            rate_ws:          data.rate_ws          || null,
            rate_lumpsum:     data.rate_lumpsum     || null,
            tce_usd_day:      data.tce_usd_day      || null,
            notes:            data.notes            || null,
            interaction_id:   data.interaction_id   || null,
            source_group:     data.source_group     || null,
            received_at:      data.received_at      || new Date().toISOString(),
        });

    if (error) console.error('[Supabase] insertRateIndication error:', error.message);
    else console.log(`[Supabase] ✓ Rate indication saved — ${data.vessel_class} ${data.route} WS${data.rate_ws}`);
}

module.exports = { logToSupabase };
