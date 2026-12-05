// Pages Function: todo lo que llega a /editar/api/* va al editor de la web (web-editor/api.mjs).
// Protegido por Cloudflare Access y, además, por la comprobación del token dentro de manejar().
import { manejar } from '../../../web-editor/api.mjs';

export function onRequest(context) {
  return manejar(context.request, context.env);
}
