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
    argp.add_argument('-o', type=str, dest='output', help='folder to write resulting documents to')
    argp.add_argument('-c', type=str, help='override config dir')
    argp.add_argument('-v', type=str, choices=['info','debug','warning','error'], help='be verbose')
    argp.add_argument('-i', type=str, help='input ledger state')
    argp.add_argument('--start-date', dest='start_date', type=datetime.datetime.fromisoformat, help='do not output entries before this date')
    argp.add_argument('--end-date', dest='end_date', type=datetime.datetime.fromisoformat, help='do not output entries after this date')
    argp.add_argument('-y', type=str, help='display only entries within the given year (overrides start-date and end-date)')
    argp.add_argument('--location', type=str, help='prefix (host url, absolute, relative) to use in output for attachment files')
    argp.add_argument('--copy', action='store_true', help='copy all resolved assets to the set location. Presumes --location.')
    argp.add_argument('xsl_path', nargs='?', type=str, default=default_xsl_file, help='path to xsl stylesheet')
    arg = argp.parse_args()

    if arg.v:
        logg.setLevel(getattr(logging, arg.v.upper()))

    cfg = usawa.config.load_config(config_dir=arg.c) 
    ctx = UsawaContext(cfg, signing=False)
    ctx.init(arg)

    asset_dir = None
    asset_dir_internal = None
    if arg.location != None:
        if arg.copy != None:
            if arg.output != None:
                asset_dir = os.path.join(arg.output, arg.location)
                asset_dir_internal = arg.location
            else:
                asset_dir = arg.location
                asset_dir_internal = arg.location
            os.makedirs(asset_dir)

    def check_resolve(entry):
        if asset_dir == None:
            return

        r = []
        (digest, data) = entry.sum()
        k = digest.hex()
        v = ctx.resolver.get(k)
        logg.debug('entry ok: {}'.format(k))
        r.append((k, v,))
        for o in entry.attachment:
            k = o.get_digest()
            v = None
            try:
                v = ctx.resolver.get(k)
            except FileNotFoundError as e:
                logg.warning('attachment {} not found: {}'.format(k, e))
                continue
            logg.debug('attachment ok: {}'.format(k))
            r.append((k, v,))

        for v in r:
            fp = os.path.join(asset_dir, v[0])
            f = open(fp, 'wb')
            f.write(v[1])
            f.close()
            logg.info('copy {} to {}'.format(k, asset_dir))

    ctx.store.load(entry_callback_post=check_resolve)

    tree = ctx.ledger.to_tree()
    o = lxml.etree.parse(arg.xsl_path)

    ns = {"xsl": "http://www.w3.org/1999/XSL/Transform"}
    if asset_dir == None:
        asset_dir = arg.location
    if asset_dir != None:
        s = None
        if asset_dir_internal != None:
            s = asset_dir_internal
        else:
            s = os.path.realpath(asset_dir)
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

    w = None
    wclose = False
    if arg.output:
        fp = os.path.join(arg.output, 'log.html')
        w = open(fp, 'wb')
    else:
        w = sys.stdout.buffer
    w.write(r)
    if wclose:
        w.close()


if __name__ == '__main__':
    main()
