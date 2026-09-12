"""The three PostgreSQL-on-AKS diagrams. Run: python3 pg_diagrams.py <outdir>"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from svgkit import *

OUT = sys.argv[1] if len(sys.argv) > 1 else 'out'
os.makedirs(OUT, exist_ok=True)


def save(d):
    open(f'{OUT}/{d.slug}.html', 'w').write(d.html())
    print('wrote', d.slug, f'{d.w}x{d.h}')


# ---------------------------------------------------------------- 1. cluster
d = Diagram('pg-cluster', 'PostgreSQL on AKS: one primary, two streaming replicas, three zones',
            'Inside an AKS cluster spanning three availability zones, the CloudNativePG operator manages a primary in zone 1 and two read replicas in zones 2 and 3; WAL streams from the primary to both replicas, all instances persist to Azure Premium SSD v2, and WAL is archived with backups to Azure Blob Storage.',
            960, 560)
d.zone(48, 56, 864, 368, 'AKS cluster · 3 availability zones')
op = (304, 88, 352, 52)
inst_y, iw, ih = 200, 200, 88
prim = (96, inst_y, iw, ih); r1 = (380, inst_y, iw, ih); r2 = (664, inst_y, iw, ih)
storage = (96, 336, 768, 56)
blob = (392, 472, 176, 56)
# operator manages the three instances (dashed = control, not data)
for box in (prim, r1, r2):
    cx = box[0] + box[2] / 2
    d.arrow([(op[0] + op[2] / 2, op[1] + op[3]), (op[0] + op[2] / 2, 168), (cx, 168), (cx, box[1])] if box is not r1 else [(op[0] + op[2] / 2, op[1] + op[3]), (cx, box[1])], kind='dashed')
d.arrow_label(232, 168, 'manages ha', color=SOFT)
# WAL streams primary -> replicas
d.arrow([(prim[0] + prim[2], 244), (r1[0], 244)], kind='accent', label='wal stream')
d.arrow([(prim[0] + 160, prim[1] + prim[3]), (prim[0] + 160, 316), (r2[0] + 136, 316), (r2[0] + 136, r2[1] + r2[3])], kind='accent', label='wal stream', label_at=(528, 316), label_side='below')
# WAL archive out of the cluster
d.arrow([(prim[0] + 40, prim[1] + prim[3]), (prim[0] + 40, 316), (72, 316), (72, 448), (blob[0] + blob[2] / 2, 448), (blob[0] + blob[2] / 2, blob[1])], kind='dashed', label='wal archive + backups', label_at=(232, 448))
d.node(*op, 'CloudNativePG operator', sub='watches the Cluster CRD · manages failover')
d.node(*prim, 'Primary', kind='focal', lines=['zone 1', 'pg-cluster-1', 'RW · 5432'])
d.node(*r1, 'Replica 1', lines=['zone 2', 'pg-cluster-2', 'RO · 5432'])
d.node(*r2, 'Replica 2', lines=['zone 3', 'pg-cluster-3', 'RO · 5432'])
d.node(*storage, 'Azure Premium SSD v2', sub='persistent volume claims · every instance persists here', kind='store')
d.node(*blob, 'Azure Blob Storage', sub='backups + WAL archive', kind='external')
save(d)

# ---------------------------------------------------------------- 2. WAL replication
d = Diagram('pg-wal-replication', 'How streaming replication moves a commit to a replica',
            'A client commit is written to the WAL buffer, flushed to 16 MB WAL segment files, shipped by the wal_sender process over a TCP/TLS connection to the replica’s wal_receiver, and applied to the replica’s data files.',
            960, 416)
d.zone(48, 56, 416, 328, 'primary')
d.zone(496, 56, 416, 328, 'replica')
client = (80, 88, 136, 48)
buf = (80, 176, 160, 56); seg = (296, 176, 160, 56)
sender = (80, 296, 168, 48)
recv = (528, 296, 168, 48); applied = (528, 176, 168, 56)
d.arrow([(client[0] + client[2] / 2, client[1] + client[3]), (client[0] + client[2] / 2, buf[1])], label='begin · insert · commit', label_side='right')
d.arrow([(buf[0] + buf[2], 204), (seg[0], 204)], label='flush')
d.arrow([(seg[0] + seg[2] / 2, seg[1] + seg[3]), (seg[0] + seg[2] / 2, 272), (sender[0] + sender[2] / 2, 272), (sender[0] + sender[2] / 2, sender[1])], marker=True)
d.arrow([(sender[0] + sender[2], 320), (recv[0], 320)], kind='accent', label='tcp / tls stream')
d.arrow([(recv[0] + recv[2] / 2, recv[1]), (recv[0] + recv[2] / 2, applied[1] + applied[3])], label='apply', label_side='right')
d.node(*client, 'Client', kind='input')
d.node(*buf, 'WAL buffer', sub='in memory · written first')
d.node(*seg, 'WAL segment files', sub='pg_wal/ · 16 MB each', kind='store')
d.node(*sender, 'wal_sender', sub='process on primary', kind='focal')
d.node(*recv, 'wal_receiver', sub='process on replica')
d.node(*applied, 'Replica data files', sub='consistent, modulo lag', kind='store')
save(d)

# ---------------------------------------------------------------- 3. async vs sync (two sequence panels)
d = Diagram('pg-sync-vs-async', 'Asynchronous versus synchronous replication',
            'Left, asynchronous: the primary writes WAL, returns OK to the client, then ships WAL to the replica. Right, synchronous: the primary ships WAL and waits for the replica’s acknowledgement before returning OK.',
            960, 392)
d.divider(480, 40, 352)
d.eyebrow(56, 56, 'asynchronous · default')
d.eyebrow(520, 56, 'synchronous')


def panel(x0, sync):
    actors = [('Client', x0 + 16), ('Primary', x0 + 168), ('Replica', x0 + 320)]
    aw, ah, ay = 104, 36, 72
    top, bottom = ay + ah, 328
    cxs = []
    for name, x in actors:
        cx = x + aw / 2
        cxs.append(cx)
        d.lifeline(cx, top, bottom)
    c, p, r = cxs
    if not sync:
        d.arrow([(c, 144), (p, 144)], kind='ink', label='commit')
        d.activation(p, 144, 120)
        d.text(p + 12, 176, 'write WAL', size=8, color=MUTED)
        d.arrow([(p, 200), (c, 200)], kind='accent', label='ok', label_at=((c + p) / 2, 200))
        d.arrow([(p, 248), (r, 248)], kind='async', label='send WAL · fire and forget')
    else:
        d.arrow([(c, 144), (p, 144)], kind='ink', label='commit')
        d.activation(p, 144, 152)
        d.text(p + 12, 176, 'write WAL', size=8, color=MUTED)
        d.arrow([(p, 200), (r, 200)], label='send WAL')
        d.activation(r, 200, 40)
        d.arrow([(r, 240), (p, 240)], kind='return', label='ack')
        d.arrow([(p, 284), (c, 284)], kind='accent', label='ok', label_at=((c + p) / 2, 284))
    for name, x in actors:
        d.node(x, ay, aw, ah, name, kind='input' if name == 'Client' else ('focal' if name == 'Primary' else 'backend'))


panel(56, False)
panel(520, True)
save(d)
print('done')
