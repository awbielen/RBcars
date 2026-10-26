import { json } from '../../../lib/api.js';
export const onRequestGet = ({ data }) => json({ user: data.staff });
