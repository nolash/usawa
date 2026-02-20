<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0" 
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:u="http://usawa.defalsify.org/">
  
  <!-- Output: XML without declaration, no indentation -->
  <xsl:output method="xml" omit-xml-declaration="yes" indent="no" encoding="UTF-8"/>
  
  <!-- Remove all whitespace-only text nodes -->
  <xsl:strip-space elements="*"/>
  
  <!-- Identity template: copy everything -->
  <xsl:template match="@*|node()">
    <xsl:copy>
      <xsl:apply-templates select="@*|node()"/>
    </xsl:copy>
  </xsl:template>
  
  <!-- Remove sig elements (non-immutable) -->
  <xsl:template match="u:sig"/>
  <xsl:template match="sig"/>
</xsl:stylesheet>