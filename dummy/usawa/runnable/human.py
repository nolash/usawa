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
    argp.add_argument('--start-date', dest='start_date', type=datetime.datetime.fromisoformat, help='do not output entries before this date')
    argp.add_argument('--end-date', dest='end_date', type=datetime.datetime.fromisoformat, help='do not output entries after this date')
    argp.add_argument('-y', type=str, help='display only entries within the given year (overrides start-date and end-date)')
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

    start_date = None
    end_date = None
    if arg.y:
        start_date = arg.y + '-01-01'
        end_date = arg.y + '-12-31'
    else:
        if arg.start_date:
            start_date = arg.start_date.strftime('%Y-%m-%d')
        if arg.end_date:
            end_date = arg.end_date.strftime('%Y-%m-%d')

    if start_date != None:
        logg.info('applying start date filter: {}'.format(start_date))
        element = o.xpath("//xsl:variable[@name='start']", namespaces=ns)[0]
        element.set('select', "'" + start_date + "'")

    if end_date != None:
        logg.info('applying end date filter: {}'.format(end_date))
        element = o.xpath("//xsl:variable[@name='end']", namespaces=ns)[0]
        element.set('select', "'" + end_date + "'")

    xsl = lxml.etree.XSLT(o)
    v = xsl(tree)
    for e in xsl.error_log:
        logg.error('xsl message: {}'.format(e.message))
    r = lxml.etree.tostring(v, pretty_print=True)
    sys.stdout.buffer.write(r)


if __name__ == '__main__':
    main()
