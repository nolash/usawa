<?xml version="1.0"?>

<xsl:stylesheet version="1.0"
xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
xmlns:usawa="http://usawa.defalsify.org/">
<xsl:output method="html" version="4.01" encoding="UTF-8" indent="yes"/>
<xsl:variable name="attachmentprefix" select="'./'" />
<xsl:variable name="start" select="'0000-00-00'" />
<xsl:variable name="end"  select="'9999-99-99'" />
<xsl:key name="unit" match="units/unit" use="@sym" />

<xsl:template match="/">
	<html>
		<head>
			<title>Ledger</title>
			<style type="text/css">
				table.ledger td {
				vertical-align: top;
				}
				td.fix {
				white-space: nowrap;
				}
			</style>
		</head>
		<body>
			<xsl:apply-templates select="usawa:ledger" />
		</body>
	</html>
</xsl:template>

<xsl:template match="usawa:ledger">
	<xsl:apply-templates select="usawa:units" />
	<table class="ledger">
		<tr>
			<th>serial</th>
			<th>date</th>
			<th>description</th>
			<th colspan="2">inputs</th>
			<th colspan="2">outputs</th>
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
	<td class="fix"><xsl:value-of select="date" /></td>
	<td><xsl:value-of select="description" /></td>
	<td class="movement fix">
		<xsl:for-each select="debit">
			<p><xsl:value-of select="@type" />/<xsl:value-of select="account" /></p>
		</xsl:for-each>
	</td>
	<td class="movement fix">
		<xsl:for-each select="debit">
			<p>
				<span class="unit"><xsl:value-of select="unit"/></span>
				<span class="amount">
			<xsl:variable name="n" select="number(key('unit', unit)/precision)" />
			<xsl:variable name="s" select="amount" />
			<xsl:variable name="l" select="string-length(amount)" />
			<xsl:choose>
				<xsl:when test="$l &lt;= $n" >
					<xsl:value-of select="concat('0.', substring('000000000000000000', 1, $n - $l), $s)" />
				</xsl:when>
				<xsl:otherwise>
					<xsl:value-of select="concat(substring($s, 1, $l - $n), '.', substring($s, $l - $n + 1))" />
				</xsl:otherwise>
			</xsl:choose>
				</span>
			</p>
		</xsl:for-each>

	</td>
	<td class="movement fix">
		<xsl:for-each select="credit">
			<p><xsl:value-of select="@type" />/<xsl:value-of select="account" /></p>
		</xsl:for-each>
	</td>
	<td class="movement fix">
		<xsl:for-each select="credit">
			<p>
				<span class="unit"><xsl:value-of select="unit"/></span>
				<span class="amount">
			<xsl:variable name="n" select="number(key('unit', unit)/precision)" />
			<xsl:variable name="s" select="amount" />
			<xsl:variable name="l" select="string-length(amount)" />
			<xsl:choose>
				<xsl:when test="$l &lt;= $n" >
					<xsl:value-of select="concat('0.', substring('000000000000000000', 1, $n - $l), $s)" />
				</xsl:when>
				<xsl:otherwise>
					<xsl:value-of select="concat(substring($s, 1, $l - $n), '.', substring($s, $l - $n + 1))" />
				</xsl:otherwise>
			</xsl:choose>
				</span>
			</p>
		</xsl:for-each>
	</td>
	<td><xsl:apply-templates select="usawa:attachment" /></td>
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
