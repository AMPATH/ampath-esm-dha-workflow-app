import { openmrsFetch } from '@openmrs/esm-framework';
import { getClaimsUrl, getClaimsKey } from '../../shared/utils/get-base-url';

async function claimsFetch(path: string, method: string = 'GET', body?: any) {
  try {
    const [baseUrl, claimsKey] = await Promise.all([getClaimsUrl(), getClaimsKey()]);

    const res = await openmrsFetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'AMPATH-CLAIMS-KEY': claimsKey,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    return res?.data;
  } catch (error: any) {
    return {
      success: false,
      data: null,
      message: error?.response?.data?.message || error?.message || 'Claims API request failed',
    };
  }
}

export async function fetchBillsByDate(billDate: string) {
  if (!billDate) {
    return {
      success: false,
      data: null,
      message: 'Bill date is required',
    };
  }

  return claimsFetch(`/daily-bills?locationUuId=090089ea-1352-11df-a1f1-0026b9348838&billDate=${billDate}`);
}
