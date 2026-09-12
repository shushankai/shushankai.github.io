"""The nine event-driven-architecture diagrams. Run: python3 eda_diagrams.py <outdir>"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from svgkit import *

OUT = sys.argv[1] if len(sys.argv) > 1 else 'out'
os.makedirs(OUT, exist_ok=True)
diagrams = {}


def save(d):
    open(f'{OUT}/{d.slug}.html', 'w').write(d.html())
    diagrams[d.slug] = d
    print('wrote', d.slug, f'{d.w}x{d.h}')


# ---------------------------------------------------------------- 1. sync chain
d = Diagram('eda-sync-chain', 'A synchronous call chain with one service down',
            'Four services call each other in a synchronous chain; when Payment is down for a deploy, Order, Inventory and Email all block waiting on it.',
            960, 304)
y, h, w = 72, 56, 152
xs = [64, 296, 528, 760]
names = ['Order Service', 'Payment Service', 'Inventory Service', 'Email Service']
for i, (x, n) in enumerate(zip(xs, names)):
    if i < 3:
        d.arrow([(x + w, y + h / 2), (xs[i + 1], y + h / 2)], label='wait')
for i, (x, n) in enumerate(zip(xs, names)):
    kind = 'failure' if i == 1 else 'backend'
    d.node(x, y, w, h, n, sub=('down · deploying' if i == 1 else 'blocked' if i != 1 else None), kind=kind)
d.callout(64, 200, ['One service dies and everything waiting on it breaks.',
                    'Both sides must be alive at the same moment: temporal coupling.'])
d.eyebrow(64, 244, 'request · response · wait · repeat')
save(d)

# ---------------------------------------------------------------- 2. broker fan-out
d = Diagram('eda-broker-fanout', 'Announce and move on: an event fans out through a broker',
            'The Order Service publishes an OrderPlaced event to a broker; Payment, Inventory, Email and Analytics each consume it independently, and a future service can subscribe without changing the producer.',
            960, 420)
# nodes geometry
prod = (56, 176, 160, 56)
evt = (280, 176, 152, 56)
brk = (496, 104, 88, 200)
cons_x, cons_w, cons_h = 680, 176, 44
cons_y = [72, 136, 200, 264]
cons = ['Payment', 'Inventory', 'Email', 'Analytics']
d.arrow([(prod[0] + prod[2], 204), (evt[0], 204)], label='publish')
d.arrow([(evt[0] + evt[2], 204), (brk[0], 204)], kind='accent')
for cy in cons_y:
    mid = cy + cons_h / 2
    d.arrow([(brk[0] + brk[2], 204), (632, 204), (632, mid), (cons_x, mid)])
# future subscriber (dashed, no arrow)
d.arrow([(632, 204), (632, 350), (cons_x, 350)], kind='dashed', marker=False)
d.node(*prod, 'Order Service', sub='producer', kind='backend')
d.node(*evt, 'OrderPlaced', sub='event · a fact', kind='focal')
d.node(*brk, 'Broker', sub='topic', kind='store')
for cy, n in zip(cons_y, cons):
    d.node(cons_x, cy, cons_w, cons_h, n)
d.node(cons_x, 328, cons_w, 44, 'Future service?', sub='just subscribe', kind='optional')
d.callout(56, 268, ['The producer does not know,', 'or care, who is listening.'])
save(d)

# ---------------------------------------------------------------- 3. topologies
d = Diagram('eda-topologies', 'Choreography versus orchestration',
            'Left, broker topology: services react to each other’s events with no central coordinator. Right, mediator topology: an orchestrator receives the event and directs services B, C and D in order.',
            960, 392)
d.divider(480, 40, 352)
d.eyebrow(56, 56, 'Choreography · broker topology')
d.eyebrow(520, 56, 'Orchestration · mediator topology')
# left: A -> B -> C -> D reacting chain, laid out as a square with return to A
A = (72, 96, 128, 44); B = (272, 96, 128, 44); C = (272, 216, 128, 44); Dn = (72, 216, 128, 44)
d.arrow([(A[0] + A[2], 118), (B[0], 118)], label='event')
d.arrow([(336, B[1] + B[3]), (336, C[1])], label='event', label_side='right')
d.arrow([(C[0], 238), (Dn[0] + Dn[2], 238)], label='event')
d.arrow([(136, Dn[1]), (136, A[1] + A[3])], label='event', label_side='left')
for box, n in ((A, 'Service A'), (B, 'Service B'), (C, 'Service C'), (Dn, 'Service D')):
    d.node(*box, n)
d.callout(72, 312, ['Everyone reacts to the', 'events they see.'])
# right: orchestrator hub
orc = (632, 96, 168, 52)
tgt_y = 232
tgts = [(528, 'Service B'), (672, 'Service C'), (816, 'Service D')]
d.arrow([(orc[0] + orc[2] / 2, orc[1] + orc[3]), (orc[0] + orc[2] / 2, 188), (528 + 56, 188), (528 + 56, tgt_y)], label='step 1', label_at=(584, 188))
d.arrow([(orc[0] + orc[2] / 2, orc[1] + orc[3]), (orc[0] + orc[2] / 2, tgt_y)], label='step 2', label_side='right', label_at=(724, 204))
d.arrow([(orc[0] + orc[2] / 2, orc[1] + orc[3]), (orc[0] + orc[2] / 2, 188), (816 + 56, 188), (816 + 56, tgt_y)], label='step 3', label_at=(848, 188))
d.node(*orc, 'Orchestrator', sub='central conductor', kind='focal')
for x, n in tgts:
    d.node(x, tgt_y, 112, 44, n)
d.arrow([(528, 118), (orc[0], 118)], label='event', label_at=(576, 118))
d.callout(528, 312, ['A central conductor', 'directs everything.'])
save(d)

# ---------------------------------------------------------------- 4. pub/sub
d = Diagram('eda-pubsub', 'Publish / subscribe: one event, many independent consumers',
            'OrderService publishes to the orders topic; PaymentSvc, Inventory, EmailSvc and Analytics each hold their own subscription, and a new consumer subscribes with zero changes to the producer.',
            960, 344)
prod = (64, 72, 176, 56)
topic = (64, 176, 832, 48)
d.arrow([(152, prod[1] + prod[3]), (152, topic[1])], label='event', label_side='right')
subs = [(360, 'PaymentSvc'), (500, 'Inventory'), (640, 'EmailSvc'), (780, 'Analytics')]
for x, n in subs:
    d.arrow([(x + 56, topic[1] + topic[3]), (x + 56, 268)])
    d.node(x, 268, 112, 44, n)
d.node(*prod, 'OrderService', sub='producer')
d.node(*topic, 'Topic "orders"', sub='one message, every subscriber gets a copy', kind='focal')
d.node(64, 268, 176, 44, 'New consumer?', sub='subscribe · producer unchanged', kind='optional')
d.arrow([(152, topic[1] + topic[3]), (152, 268)], kind='dashed', marker=False)
save(d)

# ---------------------------------------------------------------- 5. event log
d = Diagram('eda-event-log', 'Event streaming: an append-only log with per-consumer offsets',
            'Events are appended to partition 0 in order; Consumer A reads at offset 2 and Consumer B at offset 4, each tracking its own position and free to rewind or replay.',
            960, 344)
d.zone(56, 72, 848, 120, 'partition 0 · append-only log')
seg_x0, seg_w, seg_y, seg_h = 88, 104, 112, 48
for i in range(7):
    x = seg_x0 + i * (seg_w + 8)
    if i < 6:
        d.node(x, seg_y, seg_w, seg_h, f'ev.{i}', kind='store', name_size=12)
    else:
        d.node(x, seg_y, seg_w, seg_h, 'ev.6', sub='next', kind='optional')
# producer appends at the tail
d.arrow([(seg_x0 + 6 * (seg_w + 8) + seg_w / 2, 40), (seg_x0 + 6 * (seg_w + 8) + seg_w / 2, seg_y)], kind='accent', label='append', label_side='right')
d.text(seg_x0 + 6 * (seg_w + 8) + seg_w / 2, 32, 'PRODUCER', size=8, color=ACCENT, anchor='middle', tracking='0.16em', weight=500)
# consumers below reading at offsets 2 and 4
for off, name, x in ((2, 'Consumer A', 240), (4, 'Consumer B', 496)):
    tx = seg_x0 + off * (seg_w + 8) + seg_w / 2
    d.arrow([(x + 72, 240), (x + 72, 216), (tx, 216), (tx, seg_y + seg_h)], label=f'offset {off}', label_at=((x + 72 + tx) / 2, 216))
    d.node(x, 240, 144, 44, name, sub=f'offset: {off}')
d.callout(56, 320, ['Each consumer tracks its own position. It can rewind, replay, or read at its own pace.'])
save(d)

# ---------------------------------------------------------------- 6. CQRS
d = Diagram('eda-cqrs', 'CQRS: separate write and read models',
            'A client sends commands through a validating write model to the write database, and queries through an optimised read model backed by replicas; events published from the write side keep the read side eventually consistent.',
            960, 392)
d.zone(232, 56, 672, 112, 'write path · commands')
d.zone(232, 216, 672, 112, 'read path · queries')
client = (56, 152, 120, 64)
cmd = (256, 88, 128, 56); wm = (440, 88, 152, 56); wdb = (648, 88, 128, 56)
qry = (256, 248, 128, 56); rm = (440, 248, 152, 56); rdb = (648, 248, 128, 56)
# client -> command / query
d.arrow([(client[0] + client[2], 168), (208, 168), (208, 116), (cmd[0], 116)])
d.arrow([(client[0] + client[2], 200), (208, 200), (208, 276), (qry[0], 276)])
d.arrow([(cmd[0] + cmd[2], 116), (wm[0], 116)])
d.arrow([(wm[0] + wm[2], 116), (wdb[0], 116)], label='write')
d.arrow([(qry[0] + qry[2], 276), (rm[0], 276)])
d.arrow([(rdb[0], 276), (rm[0] + rm[2], 276)], label='read')
d.arrow([(wdb[0] + wdb[2] / 2, wdb[1] + wdb[3]), (wdb[0] + wdb[2] / 2, rdb[1])], kind='async', label='event published', label_side='right')
d.node(*client, 'Client', kind='input')
d.node(*cmd, 'Command')
d.node(*wm, 'Write model', sub='validates', kind='focal')
d.node(*wdb, 'Write DB', sub='consistency', kind='store')
d.node(*qry, 'Query')
d.node(*rm, 'Read model', sub='optimised for reads')
d.node(*rdb, 'Read DB', sub='replicas · 5×', kind='store')
d.callout(56, 360, ['Trade-off: the read model is eventually consistent, usually milliseconds behind.'])
save(d)

# ---------------------------------------------------------------- 7. saga
d = Diagram('eda-saga', 'The saga pattern: local transactions with compensation',
            'A happy path of four local transactions ends with the order approved; when step 3 fails, compensating transactions run backwards to release credit and cancel the order.',
            960, 344)
d.eyebrow(56, 56, 'happy path')
steps = [(56, 'Create order', 'pending'), (232, 'Reserve credit', 'ok'), (408, 'Reserve inventory', 'ok'), (584, 'Process payment', 'ok')]
y1, w1, h1 = 72, 144, 56
for i, (x, n, s) in enumerate(steps):
    if i < 3:
        d.arrow([(x + w1, y1 + h1 / 2), (steps[i + 1][0] + 0, y1 + h1 / 2)])
d.arrow([(584 + w1, y1 + h1 / 2), (776, y1 + h1 / 2)], kind='accent')
for i, (x, n, s) in enumerate(steps):
    d.node(x, y1, w1, h1, f'{i + 1}. {n}', sub=s, kind='backend')
d.node(776, y1, 128, h1, 'Approved', sub='order complete', kind='focal')
d.eyebrow(56, 196, 'when step 3 fails · compensate backwards')
y2 = 212
d.node(488, y2, w1, h1, '3. Reserve inventory', sub='failed', kind='failure')
d.arrow([(488, y2 + h1 / 2), (272 + w1, y2 + h1 / 2)], kind='return', label='undo 2')
d.arrow([(272, y2 + h1 / 2), (56 + w1, y2 + h1 / 2)], kind='return', label='undo 1')
d.node(272, y2, w1, h1, 'Release credit', sub='compensating tx')
d.node(56, y2, w1, h1, 'Cancel order', sub='compensating tx')
d.callout(672, 236, ['Each step is a local transaction.', 'A failure triggers compensating', 'transactions in reverse order.'])
save(d)

# ---------------------------------------------------------------- 8. outbox
d = Diagram('eda-outbox', 'The dual-write problem and the transactional outbox',
            'Left: a service saves to its database but the separate publish to Kafka fails, leaving a silent inconsistency. Right: the event is written to an outbox table in the same transaction and a CDC relay publishes it reliably.',
            960, 440)
d.divider(480, 40, 400)
d.eyebrow(56, 56, 'the problem · two writes')
d.eyebrow(520, 56, 'the outbox solution · one transaction')
# left
svc = (176, 80, 128, 48)
db = (72, 208, 128, 56); kf = (272, 208, 128, 56)
d.arrow([(svc[0] + 32, svc[1] + svc[3]), (svc[0] + 32, 168), (db[0] + db[2] / 2, 168), (db[0] + db[2] / 2, db[1])], label='1. save', label_at=(150, 168))
d.arrow([(svc[0] + 96, svc[1] + svc[3]), (svc[0] + 96, 168), (kf[0] + kf[2] / 2, 168), (kf[0] + kf[2] / 2, kf[1])], kind='dashed', label='2. publish', label_at=(310, 168))
d.node(*svc, 'Service')
d.node(*db, 'Database', sub='updated', kind='store')
d.node(*kf, 'Kafka', sub='publish failed', kind='failure')
d.callout(72, 312, ['The database has the data,', 'but nobody knows.', 'Silent inconsistency.'])
# right
svc2 = (664, 80, 128, 48)
d.zone(536, 168, 384, 96, 'same database transaction', kind='security')
data = (560, 196, 152, 52); outbox = (744, 196, 152, 52)
relay = (664, 296, 152, 48); kafka = (664, 376, 152, 48)
d.arrow([(svc2[0] + svc2[2] / 2, svc2[1] + svc2[3]), (svc2[0] + svc2[2] / 2, 172)], marker=False)
d.arrow([(svc2[0] + svc2[2] / 2, 172), (data[0] + data[2] / 2, 172), (data[0] + data[2] / 2, data[1])], label='1. business data', label_at=(636, 156))
d.arrow([(svc2[0] + svc2[2] / 2, 172), (outbox[0] + outbox[2] / 2, 172), (outbox[0] + outbox[2] / 2, outbox[1])], label='1. event row', label_at=(820, 156))
d.arrow([(outbox[0] + outbox[2] / 2, outbox[1] + outbox[3]), (outbox[0] + outbox[2] / 2, 280), (relay[0] + relay[2] / 2, 280), (relay[0] + relay[2] / 2, relay[1])], label='2. tail log', label_at=(880, 280))
d.arrow([(relay[0] + relay[2] / 2, relay[1] + relay[3]), (relay[0] + relay[2] / 2, kafka[1])], kind='accent', label='3. publish', label_side='right')
d.node(*svc2, 'Service')
d.node(*data, 'Data tables', kind='store')
d.node(*outbox, 'Outbox table', kind='focal')
d.node(*relay, 'CDC relay', sub='Debezium')
d.node(*kafka, 'Kafka', sub='reliable', kind='store')
save(d)

# ---------------------------------------------------------------- 9. hard parts
d = Diagram('eda-hard-parts', 'Where event-driven architecture bites',
            'Six recurring difficulties radiate from an event-driven system: debugging across async services, eventual consistency, event soup, message ordering, schema evolution and idempotency.',
            960, 392)
hub = (400, 160, 160, 72)
left = [(72, 64, 'Debugging', 'across 8 async services'), (72, 168, 'Event soup', 'hundreds of events, no trace'), (72, 272, 'Message ordering', 'Cancel before Place?!')]
right = [(688, 64, 'Eventual consistency', 'read lag'), (688, 168, 'Schema evolution', '15 consumers depend on it'), (688, 272, 'Idempotency', 'duplicates will happen')]
bw, bh = 200, 56
for x, y, n, s in left:
    d.arrow([(hub[0], 196), (352, 196), (352, y + bh / 2), (x + bw, y + bh / 2)] if y != 168 else [(hub[0], 196), (x + bw, 196)], marker=True)
for x, y, n, s in right:
    d.arrow([(hub[0] + hub[2], 196), (608, 196), (608, y + bh / 2), (x, y + bh / 2)] if y != 168 else [(hub[0] + hub[2], 196), (x, 196)], marker=True)
for x, y, n, s in left + right:
    d.node(x, y, bw, bh, n, sub=s, sub_mono=False)
d.node(*hub, 'Event-driven', sub='architecture', kind='focal', sub_mono=False)
d.callout(56, 368, ['Let me be brutally honest about where EDA bites you.'])
save(d)

print('done', len(diagrams))
