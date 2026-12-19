import { apiUrl } from './apiUrl';
import { isReadOnlyApiRequest } from '../utils/apiOperations';
import { assertProductionOperation } from './developerTestMode';
export const productionFetch: typeof fetch = (input, init) => {
  const method = init?.method || (input instanceof Request ? input.method : 'GET');
  if (!isReadOnlyApiRequest(method, typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)) assertProductionOperation();
  return fetch(typeof input === 'string' ? apiUrl(input) : input, init);
};
