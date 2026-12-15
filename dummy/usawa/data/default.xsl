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
					line-height: 1.2;
				}
				table.ledger td p {
					margin-block: 0;
					line-height: 1.2;
				}
				td.fix {
					white-space: nowrap;
				}
				table.ledger th {
					background-color: #000;
					color: #fff;
				}
				table.ledger th, table.ledger td {
					padding: 0.2em 0.2em 0.2em 0.2em;
				}
				table.ledger tr:nth-child(even) {
					background-color: #f2f2f2;
				}
				table.ledger td ul {
					list-style: none;
					padding: 0;
				}
				table.ledger td ul li:before {
					content: '\21AF';
					margin-left: 1.0em;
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
			<xsl:choose>
				<xsl:when test="starts-with(amount, '-')">
					<xsl:variable name="abs" select="substring(amount, 2)" /> 
					<xsl:variable name="l" select="string-length($abs)" />
					<xsl:choose>
						<xsl:when test="$l &lt;= $n" >
							-<xsl:value-of select="concat('0.', substring('000000000000000000', 1, $n - $l), $abs)" />
						</xsl:when>
						<xsl:otherwise>
							-<xsl:value-of select="concat(substring($abs, 1, $l - $n), '.', substring($abs, $l - $n + 1))" />
						</xsl:otherwise>
					</xsl:choose>
				</xsl:when>
				<xsl:otherwise>
					<xsl:variable name="abs" select="amount" /> 
					<xsl:variable name="l" select="string-length($abs)" />
					<xsl:choose>
						<xsl:when test="$l &lt;= $n" >
							<xsl:value-of select="concat('0.', substring('000000000000000000', 1, $n - $l), $abs)" />
						</xsl:when>
						<xsl:otherwise>
							<xsl:value-of select="concat(substring($abs, 1, $l - $n), '.', substring($abs, $l - $n + 1))" />
						</xsl:otherwise>
					</xsl:choose>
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
			<xsl:choose>
				<xsl:when test="starts-with(amount, '-')">
					<xsl:variable name="abs" select="substring(amount, 2)" /> 
					<xsl:variable name="l" select="string-length($abs)" />
					<xsl:choose>
						<xsl:when test="$l &lt;= $n" >
							-<xsl:value-of select="concat('0.', substring('000000000000000000', 1, $n - $l), $abs)" />
						</xsl:when>
						<xsl:otherwise>
							-<xsl:value-of select="concat(substring($abs, 1, $l - $n), '.', substring($abs, $l - $n + 1))" />
						</xsl:otherwise>
					</xsl:choose>
				</xsl:when>
				<xsl:otherwise>
					<xsl:variable name="abs" select="amount" /> 
					<xsl:variable name="l" select="string-length($abs)" />
					<xsl:choose>
						<xsl:when test="$l &lt;= $n" >
							<xsl:value-of select="concat('0.', substring('000000000000000000', 1, $n - $l), $abs)" />
						</xsl:when>
						<xsl:otherwise>
							<xsl:value-of select="concat(substring($abs, 1, $l - $n), '.', substring($abs, $l - $n + 1))" />
						</xsl:otherwise>
					</xsl:choose>
				</xsl:otherwise>
			</xsl:choose>
				</span>
			</p>
		</xsl:for-each>
	</td>
	<td><ul><xsl:apply-templates select="usawa:attachment" /></ul></td>
</xsl:template>

<xsl:template match="usawa:attachment">
	<li>
		<a>
			<xsl:attribute name="href">
				<xsl:value-of select="concat($attachmentprefix, digest)" />
			</xsl:attribute>
			<xsl:value-of select="filename" />
		</a>
	</li>
</xsl:template>

</xsl:stylesheet>
