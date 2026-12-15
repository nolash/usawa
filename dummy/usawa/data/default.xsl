<?xml version="1.0"?>

<xsl:stylesheet version="1.0"
xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
xmlns:usawa="http://usawa.defalsify.org/">
<xsl:output method="html" version="4.01" encoding="UTF-8" indent="yes"/>
<xsl:variable name="attachmentprefix" select="'./'" />
<xsl:variable name="start" select="'0000-00-00'" />
<xsl:variable name="end"  select="'9999-99-99'" />

<xsl:template match="/">
	<html>
		<head>
			<title>Ledger</title>
		</head>
		<body>
			<xsl:apply-templates select="usawa:ledger" />
		</body>
	</html>
</xsl:template>

<xsl:template match="usawa:ledger">
	<table>
		<tr>
			<th>serial</th>
			<th>date</th>
			<th>description</th>
			<th>inputs</th>
			<th>outputs</th>
			<th>attachments</th>
		</tr>
	<xsl:apply-templates select="usawa:entry" />
	</table>
</xsl:template>

<xsl:template match="usawa:entry">
	<xsl:if test="number(translate($start,'-','')) &lt;= number(translate(./data/date,'-',''))" >
		<xsl:if test="number(translate($end,'-','')) &gt;= number(translate(./data/date,'-',''))" >
			<tr>
				<xsl:apply-templates select="data" />
			</tr>
		</xsl:if>
	</xsl:if>
</xsl:template>

<xsl:template match="data">
	<td><xsl:value-of select="serial" /></td>
	<td><xsl:value-of select="date" /></td>
	<td><xsl:value-of select="description" /></td>
	<td><xsl:apply-templates select="debit" /></td>
	<td><xsl:apply-templates select="credit" /></td>
	<td><xsl:apply-templates select="usawa:attachment" /></td>
</xsl:template>

<xsl:template match="debit">
	<p>(debit)</p>
</xsl:template>

<xsl:template match="credit">
	<p>(credit)</p>
</xsl:template>

<xsl:template match="usawa:attachment">
	<p>
		<a>
			<xsl:attribute name="href">
				<xsl:value-of select="concat($attachmentprefix, digest)" />
			</xsl:attribute>
			<xsl:value-of select="filename" />
		</a>
	</p>
</xsl:template>

</xsl:stylesheet>
