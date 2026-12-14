import argparse
import logging

import usawa.config
from usawa.context import UsawaContext

logging.basicConfig(level=logging.DEBUG)
logg = logging.getLogger()


def main():
    argp = argparse.ArgumentParser()
    argp.add_argument('-c', type=str, help='override config dir')
    argp.add_argument('-v', type=str, choices=['info','debug','warning','error'], help='be verbose')
    argp.add_argument('-i', type=str, help='input ledger state')
    argp.add_argument('--resolve', action='store_true', help='verify that hash can be resolved')
    arg = argp.parse_args()

    if arg.v:
        logg.setLevel(getattr(logging, arg.v.upper()))


    cfg = usawa.config.load_config(config_dir=arg.c) 
    ctx = UsawaContext(cfg, signing=False)
    ctx.init(arg)

    tags = {}
    def callback(entry):
        for v in entry.get_tags():
            if tags.get(v) == None:
                tags[v] = []
            tags[v].append(entry.serial)
            logg.info('new tag {} in {}'.format(v, entry))
        check_resolve(entry)
  

    def check_resolve(entry):
        if arg.resolve:
            (digest, data) = entry.sum()
            k = digest.hex()
            logg.info('test resolve {}'.format(k))
            ctx.resolver.get(k)

    ctx.store.load(entry_callback_post=callback)
    print(tags.keys())

if __name__ == '__main__':
    main()
