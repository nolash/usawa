import tempfile
import os

from whee.mem import MemStore

from usawa.ledger import Ledger
from usawa.store import LedgerStore
from usawa.crypto import DemoWallet
from usawa import UnitIndex
from usawa.context import UsawaContext
from usawa.config import load_config

testhelp_dir = os.path.realpath(os.path.dirname(__file__))
config_dir = os.path.join(testhelp_dir, 'config')


_pw = 'foo'
def _pwget():
    return _pw


def setup(units=['FOO']):
    fp = tempfile.mkdtemp()
    cfg = load_config(config_dir)
    db = MemStore()
    uidx = None
    for i, v in enumerate(units):
        if i == 0:
            uidx = UnitIndex(v)
        else:
            uidx.add(v)

    wallet = DemoWallet()
    ledger = Ledger(uidx, topic=b'test', wallet=wallet)
    ledger_in_path = os.path.join(fp, 'in.xml')
    ledger_out_path = os.path.join(fp, 'out.xml')
    f = open(ledger_in_path, 'w')
    f.write(ledger.to_string())
    f.close()

    ops = int(cfg.get('WALLET_OPSLIMIT', 0))
    mem = int(cfg.get('WALLET_MEMLIMIT', 0))
    store = LedgerStore(db, ledger)
    store.add_key(wallet, passphrase=_pw, opslimit=ops, memlimit=mem)
    ctx = UsawaContext(cfg, pwgetter=_pwget)
    ctx.set('db', db)
    ctx.set('in', ledger_in_path)
    ctx.set('out', ledger_out_path)
    ctx.set('ask', True)
    ctx.init()
    return ctx
