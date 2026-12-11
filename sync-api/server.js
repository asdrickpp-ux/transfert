'use strict';
const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const { Pool } = require('pg');

const app = express();
const port = Number(process.env.PORT || 10000);
const allowed = (process.env.ALLOWED_ORIGINS || '*').split(',').map(x => x.trim()).filter(Boolean);
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  max: 5,
  idleTimeoutMillis: 10000
});
const ORDER = [
  '8_de_carreau','roi_de_pique','3_de_coeur','valet_de_trefle','10_de_carreau','2_de_trefle','as_de_coeur','6_de_pique','dame_de_carreau','9_de_trefle','4_de_pique','7_de_coeur','roi_de_carreau',
  '5_de_trefle','2_de_coeur','10_de_pique','valet_de_carreau','3_de_trefle','as_de_pique','8_de_coeur','6_de_carreau','dame_de_trefle','4_de_coeur','9_de_pique','roi_de_coeur','7_de_trefle',
  '2_de_carreau','valet_de_pique','5_de_coeur','as_de_trefle','10_de_trefle','3_de_pique','dame_de_coeur','8_de_trefle','6_de_coeur','4_de_carreau','9_de_coeur','roi_de_trefle','7_de_pique',
  '5_de_carreau','valet_de_coeur','2_de_pique','as_de_carreau','10_de_coeur','3_de_carreau','dame_de_pique','8_de_pique','6_de_trefle','4_de_trefle','9_de_carreau','5_de_pique','7_de_carreau'
];

app.disable('x-powered-by');
app.use(cors({
  origin(origin, done) {
    if (!origin || allowed.includes('*') || allowed.includes(origin)) return done(null, true);
    return done(new Error('Origine non autorisée.'));
  },
  methods: ['GET','POST','OPTIONS'],
  allowedHeaders: ['Content-Type','X-Asdrick-Token'],
  maxAge: 600
}));
app.use(express.json({limit:'2kb'}));
app.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});

const sha = value => crypto.createHash('sha256').update(String(value)).digest();
const validId = id => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
async function findRoom(req,res) {
  const { rows } = await pool.query('SELECT id, token_hash, next_index, event_id, card_id, expires_at FROM asdrick_transfer_rooms WHERE id=$1 AND expires_at > NOW()', [req.params.id]);
  if (!rows[0]) { res.status(404).json({error:'Session introuvable ou expirée.'}); return null; }
  return rows[0];
}
function authorize(req,res,row) {
  const received=String(req.get('X-Asdrick-Token') || '');
  const expected=Buffer.from(row.token_hash);
  const actual=sha(received);
  if (actual.length!==expected.length || !crypto.timingSafeEqual(actual,expected)) { res.status(401).json({error:'Accès magicien refusé.'}); return false; }
  return true;
}

app.get('/health',(_req,res)=>res.json({ok:true}));
app.post('/api/rooms',async(req,res)=>{
  const roomId=String(req.body?.roomId||'');
  const token=String(req.body?.token||'');
  if(!validId(roomId)||!/^[a-f0-9]{64}$/.test(token)) return res.status(400).json({error:'Création de session invalide.'});
  try {
    await pool.query(`INSERT INTO asdrick_transfer_rooms (id,token_hash,expires_at) VALUES ($1,$2,NOW()+INTERVAL '4 hours')`,[roomId,sha(token)]);
    res.status(201).json({roomId,expiresInHours:4});
  } catch(error) {
    if(error.code==='23505') return res.status(409).json({error:'Cette session existe déjà.'});
    console.error('create room:',error.message); res.status(503).json({error:'Synchronisation indisponible.'});
  }
});
app.get('/api/rooms/:id',async(req,res)=>{
  if(!validId(req.params.id)) return res.status(400).json({error:'Identifiant invalide.'});
  try {
    const row=await findRoom(req,res); if(!row)return;
    res.json({eventId:Number(row.event_id),scanCount:Number(row.event_id),cardId:row.card_id||null,position:row.card_id?((Number(row.next_index)-1)%52)+1:null});
  } catch(error) { console.error('read room:',error.message); res.status(503).json({error:'Synchronisation indisponible.'}); }
});
app.post('/api/rooms/:id/advance',async(req,res)=>{
  if(!validId(req.params.id)) return res.status(400).json({error:'Identifiant invalide.'});
  try {
    const row=await findRoom(req,res); if(!row||!authorize(req,res,row))return;
    const {rows}=await pool.query(`UPDATE asdrick_transfer_rooms
      SET card_id=($1::text[])[(next_index % 52)::int + 1], next_index=next_index+1,
          event_id=event_id+1, expires_at=NOW()+INTERVAL '4 hours'
      WHERE id=$2 AND expires_at>NOW()
      RETURNING card_id,event_id,next_index`,[ORDER,req.params.id]);
    if(!rows[0]) return res.status(404).json({error:'Session expirée.'});
    const out=rows[0]; res.json({cardId:out.card_id,eventId:Number(out.event_id),position:((Number(out.next_index)-1)%52)+1});
  } catch(error) { console.error('advance:',error.message); res.status(503).json({error:'Synchronisation indisponible.'}); }
});
app.post('/api/rooms/:id/reset',async(req,res)=>{
  if(!validId(req.params.id)) return res.status(400).json({error:'Identifiant invalide.'});
  try {
    const row=await findRoom(req,res); if(!row||!authorize(req,res,row))return;
    await pool.query(`UPDATE asdrick_transfer_rooms SET next_index=0,event_id=event_id+1,card_id=NULL,expires_at=NOW()+INTERVAL '4 hours' WHERE id=$1`,[req.params.id]);
    res.json({reset:true});
  } catch(error) { console.error('reset:',error.message); res.status(503).json({error:'Synchronisation indisponible.'}); }
});

async function start() {
  if(!process.env.DATABASE_URL) throw new Error('DATABASE_URL est obligatoire.');
  await pool.query(`CREATE TABLE IF NOT EXISTS asdrick_transfer_rooms (
    id UUID PRIMARY KEY,
    token_hash BYTEA NOT NULL,
    next_index INTEGER NOT NULL DEFAULT 0,
    event_id BIGINT NOT NULL DEFAULT 0,
    card_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
  )`);
  await pool.query('DELETE FROM asdrick_transfer_rooms WHERE expires_at < NOW()');
  app.listen(port,'0.0.0.0',()=>console.log(`ASDRICK transfer API écoute sur ${port}`));
}
start().catch(error=>{console.error(error);process.exit(1);});
