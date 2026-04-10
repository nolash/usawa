<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:u="http://usawa.defalsify.org/">

  <xsl:output method="xml" encoding="UTF-8" indent="no"/>
  <xsl:strip-space elements="*"/>

  <!--
       journal.xslt — extract per-entry transaction detail.

       Produces:  <journal unit="SYM" entries="N">
                    <e serial="…" date="…" desc="…" ref="…">
                      <d type="…" account="…" amount="…"/>.
                      <c type="…" account="…" amount="…"/>
                    </e>
                  </journal>
  -->

  <xsl:template match="/">
    <xsl:choose>
      <xsl:when test="u:ledger"><xsl:apply-templates select="u:ledger"/></xsl:when>
      <xsl:when test="ledger"><xsl:apply-templates select="ledger"/></xsl:when>
      <xsl:otherwise><journal error="no ledger root found"/></xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <!-- Namespaced -->
  <xsl:template match="u:ledger">
    <journal unit="{u:units/@base}" entries="{count(.//u:entry)}">
      <xsl:for-each select=".//u:entry/u:data">
        <e serial="{u:serial}" date="{u:date}" desc="{u:description}" ref="{u:ref}">
          <xsl:for-each select="u:debit">
            <d type="{@type}" account="{u:account}" amount="{u:amount}" unit="{u:unit}"/>
          </xsl:for-each>
          <xsl:for-each select="u:credit">
            <c type="{@type}" account="{u:account}" amount="{u:amount}" unit="{u:unit}"/>
          </xsl:for-each>
          <xsl:for-each select="u:attachment">
            <att mime="{@mime}" uuid="{@uuid}" filename="{u:filename}" digest="{u:digest}"/>
          </xsl:for-each>
        </e>
      </xsl:for-each>
    </journal>
  </xsl:template>

  <!-- Bare -->
  <xsl:template match="ledger">
    <journal unit="{units/@base}" entries="{count(.//entry)}">
      <xsl:for-each select=".//entry/data">
        <e serial="{serial}" date="{date}" desc="{description}" ref="{ref}">
          <xsl:for-each select="debit">
            <d type="{@type}" account="{account}" amount="{amount}" unit="{unit}"/>
          </xsl:for-each>
          <xsl:for-each select="credit">
            <c type="{@type}" account="{account}" amount="{amount}" unit="{unit}"/>
          </xsl:for-each>
          <xsl:for-each select="attachment">
            <att mime="{@mime}" uuid="{@uuid}" filename="{filename}" digest="{digest}"/>
          </xsl:for-each>
        </e>
      </xsl:for-each>
    </journal>
  </xsl:template>

</xsl:stylesheet>
