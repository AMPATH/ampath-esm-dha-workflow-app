import { openmrsFetch } from "@openmrs/esm-framework";
import { getHieBaseUrl } from "./utils";
import { ClaimIntervention } from ".";

export async function addIntervention(consentToken: string, interventionCode: string, locationUuid: string) {
    const { hieBaseUrl } = await getHieBaseUrl();
    const url = `${hieBaseUrl}/interventions`;

    const payload = {
        locationUuid,
        consentToken: consentToken,
        interventionCode: interventionCode
    }
    // return await fetchUrl<any>(url, { method: "POST", payload });
    const result = await openmrsFetch<ClaimIntervention>(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        // signal: abortController.signal,
        body: payload,
    }).catch((error) => {
        const message = error?.responseBody?.message ?? "";
        if (typeof message === "object") {
            throw `${message?.join(",")}`;
        }
        throw message;
    });

    if (result?.data && "error" in result.data && "message" in result.data) {
        const message = result.data.message ?? "";
        throw message;
    }

    return result?.data;
}

export async function retireIntervention(consentToken: string, interventionCode: string, locationUuid: string) {
    const { hieBaseUrl } = await getHieBaseUrl();
    const response = await openmrsFetch<{ error?: unknown; message?: unknown }>(`${hieBaseUrl}/interventions/retire`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ consentToken, interventionCode, locationUuid }),
    });
    const data = response?.data;
    if (!data || typeof data !== 'object') {
        throw new Error('No response received when retiring the intervention.');
    }
    if (data.error) {
        const detail = data.message ?? data.error;
        throw new Error(Array.isArray(detail) ? detail.join(', ') : String(detail));
    }
    return data;
}

export async function checkInterventionExists(consentToken: string, interventionCode: string): Promise<boolean> {
    const { hieBaseUrl } = await getHieBaseUrl();
    const url = `${hieBaseUrl}/interventions/check-intervention-exists?consentToken=${encodeURIComponent(consentToken)}&interventionCode=${encodeURIComponent(interventionCode)}`;
    const response = await openmrsFetch(url);
    const data = response?.data;
    if (typeof data === 'boolean') {
        return data;
    }
    if (data && typeof data === 'object' && 'exists' in data) {
        return Boolean((data as { exists: boolean }).exists);
    }
    return Boolean(data);
}

/**
 * Ensure the intervention is on the HIE claim visit for this consent token.
 * Preauth and claim-line both require this — SHA rejects otherwise with
 * "intervention … is not in the visit for consent token …".
 */
export async function ensureInterventionOnVisit(
    consentToken: string,
    interventionCode: string,
    locationUuid: string,
    options?: { alreadyOnVisit?: boolean },
): Promise<'added' | 'exists'> {
    if (!consentToken || !interventionCode || !locationUuid) {
        throw 'Missing consent token, intervention code, or location.';
    }
    if (options?.alreadyOnVisit) {
        return 'exists';
    }

    // Local bill-order may already list the code, but HIE visit can still lack it —
    // always POST add when not confirmed on the visit. Treat "already present" as OK.
    try {
        await addIntervention(consentToken, interventionCode, locationUuid);
        return 'added';
    } catch (err) {
        const msg = String(err ?? '').toLowerCase();
        if (
            msg.includes('already') ||
            msg.includes('exist') ||
            msg.includes('duplicate')
        ) {
            return 'exists';
        }
        // If local check says it exists, continue — caller can still fail later with a clear HIE error
        try {
            if (await checkInterventionExists(consentToken, interventionCode)) {
                return 'exists';
            }
        } catch {
            // ignore
        }
        throw err;
    }
}