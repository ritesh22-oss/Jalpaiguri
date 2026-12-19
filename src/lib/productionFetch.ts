import { assertProductionOperation } from './developerTestMode';
export const productionFetch: typeof fetch = (input, init) => {
  const method = init?.method || (input instanceof Request ? input.method : 'GET');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) assertProductionOperation();
  return fetch(input, init);
};
