// Stands in for the Cloudflare Pages Function while the dev server runs.
import { onRequestPost } from '../../functions/api/bot-simulate.js';

export const prerender = false;
export const POST = ({ request }) => onRequestPost({ request });
