<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:u="http://usawa.defalsify.org/">

  <xsl:output method="xml" encoding="UTF-8" indent="no"/>
  <xsl:strip-space elements="*"/>

  <!--
       aggregate.xslt — sum debit + credit amounts per account type
       across all <entry> elements in a usawa ledger.

       Produces:  <totals unit="SYM" entries="N">
                    <income>…</income>
                    <expense>…</expense>
                    <asset>…</asset>
                    <liability>…</liability>
                    <accounts>
                      <a type="…" name="…" amount="…" date="…"/>
                    </accounts>
                  </totals>

       Handles both namespaced and bare elements.
 -->

  <xsl:template match="/">
    <xsl:choose>
      <xsl:when test="u:ledger"><xsl:apply-templates select="u:ledger"/></xsl:when>
      <xsl:when test="ledger"><xsl:apply-templates select="ledger"/></xsl:when>
      <xsl:otherwise><totals error="no ledger root found"/></xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <!-- Namespaced ledger -->
  <xsl:template match="u:ledger">
    <xsl:variable name="entries" select=".//u:entry/u:data"/>

    <xsl:variable name="income">
      <xsl:value-of select="
        sum($entries/u:debit[@type='income']/u:amount) +
        sum($entries/u:credit[@type='income']/u:amount)
      "/>
    </xsl:variable>

    <xsl:variable name="expense">
      <xsl:value-of select="
        sum($entries/u:debit[@type='expense']/u:amount) +
        sum($entries/u:credit[@type='expense']/u:amount)
      "/>
    </xsl:variable>

    <xsl:variable name="asset">
      <xsl:value-of select="
        sum($entries/u:debit[@type='asset']/u:amount) +
        sum($entries/u:credit[@type='asset']/u:amount)
      "/>
    </xsl:variable>

    <xsl:variable name="liability">
      <xsl:value-of select="
        sum($entries/u:debit[@type='liability']/u:amount) +
        sum($entries/u:credit[@type='liability']/u:amount)
      "/>
    </xsl:variable>

    <xsl:variable name="entry-count" select="count(.//u:entry)"/>
    <xsl:variable name="unit"        select="u:units/@base"/>

    <totals unit="{$unit}" entries="{$entry-count}">
      <income><xsl:value-of select="$income"/></income>
      <expense><xsl:value-of select="$expense"/></expense>
      <asset><xsl:value-of select="$asset"/></asset>
      <liability><xsl:value-of select="$liability"/></liability>
      <accounts>
        <xsl:for-each select="$entries/u:debit | $entries/u:credit">
          <a type="{@type}" name="{u:account}" amount="{u:amount}" date="{../u:date}" unit="{u:unit}"/>
        </xsl:for-each>
      </accounts>
    </totals>
  </xsl:template>

  <!-- Non-namespaced ledger -->
  <xsl:template match="ledger">
    <xsl:variable name="entries" select=".//entry/data"/>

    <xsl:variable name="income">
      <xsl:value-of select="
        sum($entries/debit[@type='income']/amount) +
        sum($entries/credit[@type='income']/amount)
      "/>
    </xsl:variable>

    <xsl:variable name="expense">
      <xsl:value-of select="
        sum($entries/debit[@type='expense']/amount) +
        sum($entries/credit[@type='expense']/amount)
      "/>
    </xsl:variable>

    <xsl:variable name="asset">
      <xsl:value-of select="
        sum($entries/debit[@type='asset']/amount) +
        sum($entries/credit[@type='asset']/amount)
      "/>
    </xsl:variable>

    <xsl:variable name="liability">
      <xsl:value-of select="
        sum($entries/debit[@type='liability']/amount) +
        sum($entries/credit[@type='liability']/amount)
      "/>
    </xsl:variable>

    <xsl:variable name="entry-count" select="count(.//entry)"/>
    <xsl:variable name="unit"        select="units/@base"/>

    <totals unit="{$unit}" entries="{$entry-count}">
      <income><xsl:value-of select="$income"/></income>
      <expense><xsl:value-of select="$expense"/></expense>
      <asset><xsl:value-of select="$asset"/></asset>
      <liability><xsl:value-of select="$liability"/></liability>
      <accounts>
        <xsl:for-each select="$entries/debit | $entries/credit">
          <a type="{@type}" name="{account}" amount="{amount}" date="{../date}" unit="{unit}"/>
        </xsl:for-each>
      </accounts>
    </totals>
  </xsl:template>

</xsl:stylesheet>
