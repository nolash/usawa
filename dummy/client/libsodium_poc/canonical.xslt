<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:u="http://usawa.defalsify.org/">

  <xsl:output method="xml" encoding="UTF-8" indent="no"/>
  <xsl:strip-space elements="*"/>

  <xsl:template match="/">
    <xsl:choose>
      <xsl:when test="u:ledger">
        <xsl:apply-templates select="u:ledger"/>
      </xsl:when>
      <xsl:when test="ledger">
        <xsl:apply-templates select="ledger"/>
      </xsl:when>
      <xsl:when test="u:entry">
        <xsl:apply-templates select="u:entry"/>
      </xsl:when>
      <xsl:when test="entry">
        <xsl:apply-templates select="entry"/>
      </xsl:when>
      <xsl:otherwise>
        <result c="NO_MATCH"/>
      </xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <xsl:template match="u:ledger">
    <xsl:variable name="units_inner">
      <xsl:for-each select="u:units/u:unit">
        <xsl:value-of select="concat('&lt;unit sym=&quot;', @sym, '&quot;&gt;')"/>
        <xsl:value-of select="concat('&lt;precision&gt;', normalize-space(u:precision), '&lt;/precision&gt;')"/>
        <xsl:value-of select="concat('&lt;exchange&gt;', normalize-space(u:exchange), '&lt;/exchange&gt;')"/>
        <xsl:text>&lt;/unit&gt;</xsl:text>
      </xsl:for-each>
    </xsl:variable>
    <xsl:variable name="canonical">
      <xsl:value-of select="concat('&lt;ledger xmlns=&quot;http://usawa.defalsify.org/&quot; version=&quot;', @version, '&quot;&gt;')"/>
      <xsl:value-of select="concat('&lt;topic&gt;', normalize-space(u:topic), '&lt;/topic&gt;')"/>
      <xsl:value-of select="concat('&lt;generated&gt;', normalize-space(u:generated), '&lt;/generated&gt;')"/>
      <xsl:value-of select="concat('&lt;src&gt;', normalize-space(u:src), '&lt;/src&gt;')"/>
      <xsl:value-of select="concat('&lt;units base=&quot;', u:units/@base, '&quot;&gt;')"/>
      <xsl:value-of select="$units_inner"/>
      <xsl:text>&lt;/units&gt;</xsl:text>
      <xsl:value-of select="concat('&lt;identity didtype=&quot;', u:identity/@didtype, '&quot; keyid=&quot;', u:identity/@keyid, '&quot;&gt;&lt;/identity&gt;')"/>
      <xsl:value-of select="concat('&lt;incoming serial=&quot;', u:incoming/@serial, '&quot;&gt;')"/>
      <xsl:value-of select="concat('&lt;real unit=&quot;', u:incoming/u:real/@unit, '&quot;&gt;')"/>
      <xsl:value-of select="concat('&lt;income&gt;', normalize-space(u:incoming/u:real/u:income), '&lt;/income&gt;')"/>
      <xsl:value-of select="concat('&lt;expense&gt;', normalize-space(u:incoming/u:real/u:expense), '&lt;/expense&gt;')"/>
      <xsl:value-of select="concat('&lt;asset&gt;', normalize-space(u:incoming/u:real/u:asset), '&lt;/asset&gt;')"/>
      <xsl:value-of select="concat('&lt;liability&gt;', normalize-space(u:incoming/u:real/u:liability), '&lt;/liability&gt;')"/>
      <xsl:text>&lt;/real&gt;</xsl:text>
      <xsl:value-of select="concat('&lt;digest algo=&quot;', u:incoming/u:digest/@algo, '&quot;&gt;')"/>
      <xsl:value-of select="normalize-space(u:incoming/u:digest)"/>
      <xsl:text>&lt;/digest&gt;</xsl:text>
      <xsl:text>&lt;/incoming&gt;</xsl:text>
      <xsl:text>&lt;/ledger&gt;</xsl:text>
    </xsl:variable>
    <result c="{$canonical}"/>
  </xsl:template>

  <xsl:template match="ledger">
    <xsl:variable name="units_inner">
      <xsl:for-each select="units/unit">
        <xsl:value-of select="concat('&lt;unit sym=&quot;', @sym, '&quot;&gt;')"/>
        <xsl:value-of select="concat('&lt;precision&gt;', normalize-space(precision), '&lt;/precision&gt;')"/>
        <xsl:value-of select="concat('&lt;exchange&gt;', normalize-space(exchange), '&lt;/exchange&gt;')"/>
        <xsl:text>&lt;/unit&gt;</xsl:text>
      </xsl:for-each>
    </xsl:variable>
    <xsl:variable name="canonical">
      <xsl:value-of select="concat('&lt;ledger xmlns=&quot;http://usawa.defalsify.org/&quot; version=&quot;', @version, '&quot;&gt;')"/>
      <xsl:value-of select="concat('&lt;topic&gt;', normalize-space(topic), '&lt;/topic&gt;')"/>
      <xsl:value-of select="concat('&lt;generated&gt;', normalize-space(generated), '&lt;/generated&gt;')"/>
      <xsl:value-of select="concat('&lt;src&gt;', normalize-space(src), '&lt;/src&gt;')"/>
      <xsl:value-of select="concat('&lt;units base=&quot;', units/@base, '&quot;&gt;')"/>
      <xsl:value-of select="$units_inner"/>
      <xsl:text>&lt;/units&gt;</xsl:text>
      <xsl:value-of select="concat('&lt;identity didtype=&quot;', identity/@didtype, '&quot; keyid=&quot;', identity/@keyid, '&quot;&gt;&lt;/identity&gt;')"/>
      <xsl:value-of select="concat('&lt;incoming serial=&quot;', incoming/@serial, '&quot;&gt;')"/>
      <xsl:value-of select="concat('&lt;real unit=&quot;', incoming/real/@unit, '&quot;&gt;')"/>
      <xsl:value-of select="concat('&lt;income&gt;', normalize-space(incoming/real/income), '&lt;/income&gt;')"/>
      <xsl:value-of select="concat('&lt;expense&gt;', normalize-space(incoming/real/expense), '&lt;/expense&gt;')"/>
      <xsl:value-of select="concat('&lt;asset&gt;', normalize-space(incoming/real/asset), '&lt;/asset&gt;')"/>
      <xsl:value-of select="concat('&lt;liability&gt;', normalize-space(incoming/real/liability), '&lt;/liability&gt;')"/>
      <xsl:text>&lt;/real&gt;</xsl:text>
      <xsl:value-of select="concat('&lt;digest algo=&quot;', incoming/digest/@algo, '&quot;&gt;')"/>
      <xsl:value-of select="normalize-space(incoming/digest)"/>
      <xsl:text>&lt;/digest&gt;</xsl:text>
      <xsl:text>&lt;/incoming&gt;</xsl:text>
      <xsl:text>&lt;/ledger&gt;</xsl:text>
    </xsl:variable>
    <result c="{$canonical}"/>
  </xsl:template>

  <xsl:template match="u:entry">
    <xsl:variable name="data" select="u:data"/>
    <xsl:variable name="debit" select="$data/u:debit"/>
    <xsl:variable name="credit" select="$data/u:credit"/>
    <xsl:variable name="canonical">
      <xsl:value-of select="'&lt;entry xmlns=&quot;http://usawa.defalsify.org/&quot;&gt;'"/>
      <xsl:text>&lt;data&gt;</xsl:text>
      <xsl:value-of select="concat('&lt;parent&gt;', normalize-space($data/u:parent), '&lt;/parent&gt;')"/>
      <xsl:value-of select="concat('&lt;ref&gt;', normalize-space($data/u:ref), '&lt;/ref&gt;')"/>
      <xsl:value-of select="concat('&lt;serial&gt;', normalize-space($data/u:serial), '&lt;/serial&gt;')"/>
      <xsl:value-of select="concat('&lt;date&gt;', normalize-space($data/u:date), '&lt;/date&gt;')"/>
      <xsl:value-of select="concat('&lt;dateTimeRegistered&gt;', normalize-space($data/u:dateTimeRegistered), '&lt;/dateTimeRegistered&gt;')"/>
      <xsl:value-of select="concat('&lt;description&gt;', normalize-space($data/u:description), '&lt;/description&gt;')"/>
      <xsl:value-of select="concat('&lt;debit type=&quot;', $debit/@type, '&quot;&gt;')"/>
      <xsl:value-of select="concat('&lt;unit&gt;', normalize-space($debit/u:unit), '&lt;/unit&gt;')"/>
      <xsl:value-of select="concat('&lt;account&gt;', normalize-space($debit/u:account), '&lt;/account&gt;')"/>
      <xsl:value-of select="concat('&lt;amount&gt;', normalize-space($debit/u:amount), '&lt;/amount&gt;')"/>
      <xsl:text>&lt;/debit&gt;</xsl:text>
      <xsl:value-of select="concat('&lt;credit type=&quot;', $credit/@type, '&quot;&gt;')"/>
      <xsl:value-of select="concat('&lt;unit&gt;', normalize-space($credit/u:unit), '&lt;/unit&gt;')"/>
      <xsl:value-of select="concat('&lt;account&gt;', normalize-space($credit/u:account), '&lt;/account&gt;')"/>
      <xsl:value-of select="concat('&lt;amount&gt;', normalize-space($credit/u:amount), '&lt;/amount&gt;')"/>
      <xsl:text>&lt;/credit&gt;</xsl:text>
      <xsl:for-each select="$data/u:attachment">
        <xsl:value-of select="concat('&lt;attachment mime=&quot;', @mime, '&quot;&gt;')"/>
        <xsl:value-of select="concat('&lt;digest algo=&quot;', u:digest/@algo, '&quot;&gt;', normalize-space(u:digest), '&lt;/digest&gt;')"/>
        <xsl:text>&lt;/attachment&gt;</xsl:text>
      </xsl:for-each>
      <xsl:text>&lt;/data&gt;</xsl:text>
      <xsl:text>&lt;/entry&gt;</xsl:text>
    </xsl:variable>
    <result c="{$canonical}"/>
  </xsl:template>

  <xsl:template match="entry">
    <xsl:variable name="data" select="data"/>
    <xsl:variable name="debit" select="$data/debit"/>
    <xsl:variable name="credit" select="$data/credit"/>
    <xsl:variable name="canonical">
      <xsl:value-of select="'&lt;entry xmlns=&quot;http://usawa.defalsify.org/&quot;&gt;'"/>
      <xsl:text>&lt;data&gt;</xsl:text>
      <xsl:value-of select="concat('&lt;parent&gt;', normalize-space($data/parent), '&lt;/parent&gt;')"/>
      <xsl:value-of select="concat('&lt;ref&gt;', normalize-space($data/ref), '&lt;/ref&gt;')"/>
      <xsl:value-of select="concat('&lt;serial&gt;', normalize-space($data/serial), '&lt;/serial&gt;')"/>
      <xsl:value-of select="concat('&lt;date&gt;', normalize-space($data/date), '&lt;/date&gt;')"/>
      <xsl:value-of select="concat('&lt;dateTimeRegistered&gt;', normalize-space($data/dateTimeRegistered), '&lt;/dateTimeRegistered&gt;')"/>
      <xsl:value-of select="concat('&lt;description&gt;', normalize-space($data/description), '&lt;/description&gt;')"/>
      <xsl:value-of select="concat('&lt;debit type=&quot;', $debit/@type, '&quot;&gt;')"/>
      <xsl:value-of select="concat('&lt;unit&gt;', normalize-space($debit/unit), '&lt;/unit&gt;')"/>
      <xsl:value-of select="concat('&lt;account&gt;', normalize-space($debit/account), '&lt;/account&gt;')"/>
      <xsl:value-of select="concat('&lt;amount&gt;', normalize-space($debit/amount), '&lt;/amount&gt;')"/>
      <xsl:text>&lt;/debit&gt;</xsl:text>
      <xsl:value-of select="concat('&lt;credit type=&quot;', $credit/@type, '&quot;&gt;')"/>
      <xsl:value-of select="concat('&lt;unit&gt;', normalize-space($credit/unit), '&lt;/unit&gt;')"/>
      <xsl:value-of select="concat('&lt;account&gt;', normalize-space($credit/account), '&lt;/account&gt;')"/>
      <xsl:value-of select="concat('&lt;amount&gt;', normalize-space($credit/amount), '&lt;/amount&gt;')"/>
      <xsl:text>&lt;/credit&gt;</xsl:text>
      <xsl:for-each select="$data/attachment">
        <xsl:value-of select="concat('&lt;attachment mime=&quot;', @mime, '&quot;&gt;')"/>
        <xsl:value-of select="concat('&lt;digest algo=&quot;', digest/@algo, '&quot;&gt;', normalize-space(digest), '&lt;/digest&gt;')"/>
        <xsl:text>&lt;/attachment&gt;</xsl:text>
      </xsl:for-each>
      <xsl:text>&lt;/data&gt;</xsl:text>
      <xsl:text>&lt;/entry&gt;</xsl:text>
    </xsl:variable>
    <result c="{$canonical}"/>
  </xsl:template>

</xsl:stylesheet>