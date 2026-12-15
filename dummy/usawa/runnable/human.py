import os
import sys
import logging
import urllib.parse
import argparse
import uuid
import datetime
import tempfile
#import getpass
import lxml.etree

import usawa.config
from usawa.context import UsawaContext
from usawa import Ledger, Entry, EntryPart, DemoWallet, UnitIndex, load, ACL, data_dir
from usawa.constant import CATEGORIES
from usawa.store import LedgerStore
from whee.valkey import ValkeyStore
from whee.fs import FsStore
from xdg_base_dirs import xdg_data_home

logging.basicConfig(level=logging.WARNING)
logg = logging.getLogger()

default_xsl_file = os.path.join(data_dir, 'default.xsl')


def main():
    argp = argparse.ArgumentParser()
    #argp.add_argument('-o', type=str, dest='output', help='output directory for resulting documents')
    argp.add_argument('-c', type=str, help='override config dir')
    argp.add_argument('-v', type=str, choices=['info','debug','warning','error'], help='be verbose')
    argp.add_argument('-i', type=str, help='input ledger state')
    argp.add_argument('--start-date', dest='start_date', type=str, help='do not output entries before this date')
    argp.add_argument('--end-date', dest='end_date', type=str, help='do not output entries after this date')
    argp.add_argument('--location', type=str, help='prefix (host url, absolute, relative) to use in output for attachment files')
    argp.add_argument('--resolve', type=str, choices=['entry', 'all'], help='verify that entry hash can be resolved')
    argp.add_argument('xsl_path', nargs='?', type=str, default=default_xsl_file, help='path to xsl stylesheet')
    arg = argp.parse_args()

    if arg.v:
        logg.setLevel(getattr(logging, arg.v.upper()))

    cfg = usawa.config.load_config(config_dir=arg.c) 
    ctx = UsawaContext(cfg, signing=False)
    ctx.init(arg)

    def check_resolve(entry):
        if arg.resolve == 'entry' or arg.resolve == 'all':
            (digest, data) = entry.sum()
            k = digest.hex()
            logg.info('test resolve {}'.format(k))
            ctx.resolver.get(k)

    ctx.store.load(entry_callback_post=check_resolve)

    tree = ctx.ledger.to_tree()
    o = lxml.etree.parse(arg.xsl_path)

    ns = {"xsl": "http://www.w3.org/1999/XSL/Transform"}
    if arg.location:
        s = os.path.realpath(arg.location)
        s = 'file://' + s
        if s[len(s)-1] != '/':
            s += '/'
        element = o.xpath("//xsl:variable[@name='attachmentprefix']", namespaces=ns)[0]
        element.set('select', "'" + s + "'")

    xsl = lxml.etree.XSLT(o)
    v = xsl(tree)
    r = lxml.etree.tostring(v, pretty_print=True)
    sys.stdout.buffer.write(r)


if __name__ == '__main__':
    main()
