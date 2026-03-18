Introduction
Table of Contents
1 Overview
1.1 Design goals
1.2 Comparison with blockchain
1.2.1 No double-spend prevention
1.2.2 No built-in finality and consensus.
1.2.3 No bundled dissemination.
1.3 Cryptography
1.4 Development state.
2 Protocol
2.1 Publishing and dissemination
2.1.1 Dissemination example
2.2 Authentication
2.2.1 Procedure
2.2.2 Quorum
2.2.3 Local authentication
2.2.4 Seal and deletion
2.2.5 Example
3 Data representation
3.1 Ledger header
3.1.1 Truncated header
3.2 Entry
3.3 Unit Index
4 Accounts
4.1 Types
4.1.1 Values
4.2 Path
5 Unit Index
5.1 Semantic structure
5.1.1 Real vs virtual
6 Identities
7 Ledger entry
7.1 Accounting items
7.2 Timing in ledger entries
8 Cache store
8.1 Keys and store identities
9 Resolvers
9.1 Defining a resolver
9.2 Security
10 Media assets
10.1 Structure
10.1.1 Lookup methods
10.1.1.1 Metadata
11 Service
12 Internals
12.1 Serialization for signature
12.1.1 Attachment
12.1.2 Entry
12.1.3 Ledger
12.2 Serialization for cache store
12.2.1 Ledger
12.2.2 Entry
12.2.2.1 Entry parts
12.2.3 Entry attachment assets
12.2.4 Unit Index
12.2.4.1 Base unit
12.2.4.2 Ledger unit
12.2.4.3 Ledger unit momentary exchange rate
12.2.5 Access Control List
12.2.6 Running Total
Appendix A XML schema
Appendix B Example XML
B.1 Ledger from initial state
1 Overview
The usawa data format specification is an attempt at creating a portable, immutable and authenticated accounting schema.

It is a decentralized ledger project without being a blockchain.

At its heart, the specification is little more than a chained of entries, where each new entry points to the previous and is cryptographically signed.

Design goals
Comparison with blockchain
Cryptography
Development state.
1.1 Design goals
Enable publishing of ledger entries regardless of technology of platform.
Primarily target an offline, local-first environment.
Natively accommodate use of multiple currencies and units of accounts.
Make receipts and other documentation aswell as conversion rates part of the immutable chain.
Tailored for individuals and small businesses.
1.2 Comparison with blockchain
Although this specification may seem similar to a blockchain concept, there are some important differences. The difference can best be defined as what usawa does not seek to provide.

No double-spend prevention
No built-in finality and consensus.
No bundled dissemination.
1.2.1 No double-spend prevention
The primary innovation of blockchains and the peer-to-peer software that support them is to solve the double-spend problem of decentralized transactions.

usawa is an accounting project, and does not seek to solve such problems.

1.2.2 No built-in finality and consensus.
The usawa specification only concentrates on how to describe an accounting ledger and its evolving state.

It leaves it up the implementer to create protocols and procedures to make sure that enough information of state is known to enough parties so that immutability can be enforced.

1.2.3 No bundled dissemination.
There is no node software specific to nor any protocol proposal for usawa that defines how to make the state of the ledger known to all relevant parties at any one time.

1.3 Cryptography
Signatures and encryption use the NaCl library. For the python implementation specifically, PyNaCl is used.

The signature algorithm is the ed25519 implementation of the https://www.rfc-editor.org/rfc/rfc8032 recommendation.

1.4 Development state.
This is the documentation for version 0.1.0.

The software is currently considered to be in alpha state.

Breaking changes may be introduced on every minor version number increase.

For each release (i.e. in git, a semver tag), the document should cover the current state of the implementation.

This documentation may cover features not yet implemented. The inline code documentation should be kept up to date before each merge to the master branch. It should be consulted when in doubt about state of features.

2 Protocol
The usawa project does not specify a strict protocol.

However, to guide the implementation to fulfill the design goals, some recommendations are given in the following.

Publishing and dissemination
Authentication
2.1 Publishing and dissemination
All parties that wish to follow the ledger must be given clear rules on how to receive new entries.

There should be more than one channel through which entries are published, and ideally these "channels" should also include different platforms.

Dissemination example
2.1.1 Dissemination example
All participants could be asked to follow both a nostr1 and an email mailist list, that both would publish the full entry data as clearly defined data structures.

Also, all participants would be encouraged to follow an EVM chain2 that could publish the latest ledger state digest in the data field of a transaction.

2.2 Authentication
In the usawa system, signatures are not part of the immutable state.

Hence, once an entry is created, multiple parties may sign off on the transaction.

Authentication is contingent on the availability of the detached signatures. In other words, it is the responibility of each party wishing to verify the ledger to collect and store the signatures.

Procedure
Quorum
Local authentication
Seal and deletion
Example
2.2.1 Procedure
To authenticate, signatures must be verified and the signers must be trusted to make authentication statements.

In principle, a trusted signature on the last entry in a chain could be understood to be a statement of the entire entry chain. However, it is recommended that client software explicitly verifies trusted signatures on every entry.

2.2.2 Quorum
It is up to the client to determine the "weight" of signatures required to be considered authentic.

This weighting can be a number of principles, at discretion of the client:

- A single valid signature. _ ‘n‘ of out ‘m‘ signatures. _ Cumulative score of individually weighted signatures.

  2.2.3 Local authentication
  It is also recommended that the software adds the client’s own signature over the entries. This way, entries can easily be authenticated in the future by merely checking for this signature.

In general, a local signature should always result in successful authentication (locally) of any data item, regardless of quorum.

2.2.4 Seal and deletion
As part of local authentication, entries should be explicitly sealed when considered authentic by the client.

To seal an entry means that the entry may no longer be deleted (or changed). It also means that any consecutive entry needs to have succeeding serial number to be successfully authenticated.

Any unsealed entry may be deleted, but doing so necessarily invalidates any succeeding entries using the digest of the deleted entry as its parent.

2.2.5 Example
Alice wants to know if a entry chain in a ledger is authentic.

Alice trusts any entry that has at least two signatures from either Bob, Carol or Dave.

Alice receives notification about a new entry. She inspects the entry. It has a signature from Carol.

Alice stores the entry, waiting for an additional signature.

Alice receives notification about a new signature. It has a signature from Dave on the same entry. Alice stores the signature.

Alice notices that the entry has quorum. Alice signs the entry. Alice stores her signature.

Alice seals the entry.

When Alices later views the ledger, each entry is authenticated against her signature.

3 Data representation
The canonical ledger data format is XML.

The XML schema is designed to allow embedding of all data necessary to verify integrity signatures, including exchange rates between units of account. It also contains additional elements that are not part of the signature, but enriches the context of the ledger and its composite parts.

Order of elements are important in the XML document. The schema is cited in appendix A.

Ledger header
Entry
Unit Index
3.1 Ledger header
The responsibility of the ledger header is to give the consumer the necessary resources to validate the entries in the ledger.

It includes:

The document version, indicating which version of schema to use.
Topic, which uniquely identifies the legder instance.
Generation date and time of the XML document.
Index of units of account used in the following entries. See Unit Index
The public key identities whose signatures appear in the document. See Public Key Identities and their trust details.
Details on resolver services that can be used to expand assets references by digests. See Resolvers and Referencing assets.
Ledger state, under the element incoming, defining the digest of the position of the entry chain the ledger document starts at. See Ledger State.
Signatures that may authenticate the ledger state.
Truncated header
3.1.1 Truncated header
An important feature of the header is to allow only a portion of the ledger’s entries to appear in the document.

This is accomplished by populating the digest and serial values in the ledger state with those of the parent of the first entry listed. See The XML example for more details.

In order to list all entries in a ledger, the digest value should be the zero-digest (64 zero-value bytes), and with a serial of 0.

3.2 Entry
Every entry is comprised of two or more parts, where there is at least one debit and one credit part. All the parts should add up to 0.

The parts represents instantaneous changes in the ledger within a single entry. E.g. at the same time an expense account and a sales tax credit.

Each part may have different units of account. In this case, conversion rates for each part must be provided in order to verify the zero sum of the parts.

The debit and credit entry part elements have identical stucture, and include:

The unit of account.
The account specifier, which is a combination of account type, and account path.
The amount in the unit of account, as decimal integer to the level of precision defined for the unit.
The entry representation also defines data necessary for the immutability chain to be verified:

The digest of the parent.
The serial number of this entry in the ledger.
The external reference of the entry, e.g. a blockchain transaction specificer or tax invoice uuid.
The date or datetime when the transaction took place. See Entry timing.
The datetime when the transaction was registered in the ledger.
A free-text description for the entry.
3.3 Unit Index
The unit index exchange rate is represented as an integer with 9 decimal precision.

For example, a value of 1.0 is represented as the integer 1000000000.

4 Accounts
Accounts are made up of two parts, type and path.

Types
Path
4.1 Types
There are four account types:

income, representing funds moving into the ledger.
expense, representing funds moving out of the ledger.
asset, representing value stored in the ledger.
liability, representing value owed in the ledger.
Values
4.1.1 Values
Values for each type are intepreted according as follows:

A positive value for income or asset means an increase in value. A positive value for expense or liability means a decrease in value.

Consider the following examples:

Taking out credit card debt (a liability) could be a positive debit value for liability (transaction leads to more liability) and a positive credit value for asset (the borrowed value the liability yields, e.g. in cash).
Paying back credit card debt (a liability) could be a negative debit value for asset (àsset has less value), and a negative credit value for liability (transaction leads to less liability).
Crediting an issued invoice that has already been paid could be a negative debit value for income, and a positive debit value for liability (i.e. the pending refund).
4.2 Path
Under each type, a path-like identifier may be freely chosen to subdivide the context under each type. This context can in turn be used to obtain granular balances and totals.

For example, rents/Apartment A could subdivide an income account type to separate it from rents/Apartment B

5 Unit Index
The account unit index defines a base reference unit for all transactions in the ledger, aswell as a means to translate between units.

For each known unit, it defines the level of decimal precision a currency denominates itself.

Additionally, it defines conversion rates between different units and the base unit of account. These conversion rates may be defined statically, fixed to dates, or fixed to dates and time. This approach accommodates both pegged and floating unit conversions.

Semantic structure
5.1 Semantic structure
A unit index defines a base unit of account, to which all conversion rates relates to. The base unit of account will have an effective conversion rate of 1.0.

Real vs virtual
5.1.1 Real vs virtual
The XML representation of the unit index defines two different elements; real and virt.

Units using the real element are assets that are in custody of the ledger owner, without an intermediary. This may include cash, metals or even self-custodied crypto.

The virt element is used to define unit balances that are in some way derivatives of real assets, and/or in custody by another party than the legder owner.

Any asset may have both a real and a virtual entry.

The classification does not differentiate between levels of derivation of virtualization.

6 Identities
Ledger headers and entry chains may be signed be more than one private key.

Each entry signature element is bundled with a keyid attribute. identity elements matching the keyid may be defined in the ledger header, mapping them to a did URI3.

The default did method is usawa, which refers to a resolution using the usawa store mechanism directly. See Identity entries in the store chapter for details.

7 Ledger entry
The ledger entry represents a double-entry accounting item placed in an immutable and signed chain.

Accounting items
Timing in ledger entries
7.1 Accounting items
An entry consists of debit and credit items, at least one of each.

The sum of all debit and credit items must be zero. A debit item used here to define a spend, where the credit item is used to define receipt.

Please See Accounts for details on how to interpret the values for each item.

7.2 Timing in ledger entries
8 Cache store
Entries, assets and keys are kept in a cache store.

It is a key-value store, the first byte expressing what type of data it holds.

Data stored is serialized using the rencode format.

The prefixes are:

0x00
Cryptographic key information, currently in this early development only contains private key, unencrypted.

0x01
Reserved for ledger metadata, currently unimplemented, as ledger state also can be loaded from XML.

0x02
Reserved for ledger index, currently inimplemented, to be used to refer to a ledger with a numeric value in the index, to save space by avoiding using topic as reference every time.

0x03
Reserved for ledger lock, currently inimplemented, to be used in aiding atomic inserts if needed.

0x04
Entry data, everything needed to reconstruct a full entry element.

0x08
Reserved for per-ledger unit index.

0x10
Asset (entry attachment) data, everything needed to reconstruct a full entry element except the actual asset data (See Lookup methods).

The CLI tools provided use the valkey store, thus expecting a valkey server to be running on an available host.

Keys and store identities
8.1 Keys and store identities
(todo)

9 Resolvers
The resolver element describes endpoints that can be used as key-value stores to expand content.

Content to resolve may include:

Ledger entries
Typically, they are content-addressed stores where a digest is used to retrieve content corresponding to the digest from a See resolver.

Resolvers are defined per lookup key algorithm, and any algorithm may have several resolvers defined. Defining more than one resolver per algorithm enables redundancy in conent retrieval.

Defining a resolver
Security
9.1 Defining a resolver
The endpoint is defined as a combination of protocol for retrieval, location for retrieval and algorithms for content lookup key. An example for a sha256 resolver could be defined as:

<resolver algo="sha256" proto="https">foo.com/content/</resolver>
9.2 Security
Note that even if an endpoint is trusted, it is always up to the client to verify that any digest used as a lookup key actually matches the content returned.

10 Media assets
Any entry may contain one or more media assets as attachments. These allow for detailed documentation of the transaction the entry represents.

Attachments are not limited to any specific type of content, but are usually a receipt, an invoice or a proof of payment.

Structure
10.1 Structure
The attachment is defined by the following data:

A slug and extension, together defining a filesystem-safe string appropriate for use as a file name. (i.e. the substrings "picture" and "png" from /foo/bar/picture.png respectively)
A (preferably succint) description of what the asset represents.
An optional external reference, intended to override the external reference in the entry element (e.g. if different parties refer to the same transaction with different identifiers).
Zero or more lookup elements, specifying the lookup key and the See method used to generate the lookup key.
A mime type string.
A uuid string.
Lookup methods
10.1.1 Lookup methods
The method may or may not be verifiable from the content.

At a minimum, any implementation should accommodate the following methods:

sha256 and sha512, for which the lookup value is the corresponding digest according to those algorithms.
uuid4, for which the key is a uuid string that may or may not be related to a content digest.
Any implementation is free to define any method it wishes, but should refrain from using well-known method strings like the above.

If the lookup element is missing from an asset, any matching resolvers should be attempted in turn.

Metadata
10.1.1.1 Metadata
The lookup method should provide the mime type of the contents (e.g. Content-Type header over http).

It can also provide file name (e.g. Content-Disposition header over http), aswell as other metadata defined in the Attachment schema.

11 Service
usawa provides a socket daemon service to allow multiple clients operate on the same cache store concurrently.

It is currently implemented as a Unix socket and a TCP socket.

The daemon will be run with its own private key, and will sign all responses.

The daemon will also provide an authentication mechanism, checking access to the store with an ACL and a signature for each request.

12 Internals
Serialization for signature
Serialization for cache store
12.1 Serialization for signature
Object XML representations are used to generate signature material. The XML is canonicalized using the C14N 2.0 standard, and all unnecessary whitespace is removed.

Signatures are calculated and embedded on three elements individually, while at the same time having a hierarchical relation. Some data is omitted from the full XML representation.

The following describes any transformation applied to the XML. Also, any sig elements are removed before .

Where expendient, LEB128s encoding is used for variable-length integer encoding.

Attachment
Entry
Ledger
12.1.1 Attachment
Before canonicalization, the entry attachment element is reduced to contents that can be recreated with only the actual file data available:

The mime attribute.
The digest element.
12.1.2 Entry
Contains zero or more Attachment elements, as specified above.

Otherwise, used in its entirety.

12.1.3 Ledger
Before signing, the last known entry is applied to the ledger state, and all entry elements are removed.

The digest sub-element and serial attribute of the ledger/incoming element is set accordingly. See Truncated header.

Thus, the XML used to calculate the ledger state signature material is the ledger element without any entry elements.

12.2 Serialization for cache store
This serialization is used as compact representation of the data in the cache store.

Serialization uses the rencode format, and all individual elements are elements in a list.

The lookup key descriptions below are enumerated. Each element in the list should be concatenated in order, without intermediate data.

Any optional and undefined elements must contain a null value in the serialization.

See Cache store for more details.

Ledger
Entry
Entry attachment assets
Unit Index
Access Control List
Running Total
12.2.1 Ledger
The lookup key for the ledger cache item is:

0x01
The literal bytes of the ledger topic
The list elements for the value are generated as follows:

topic, literal bytes.
The current state serial, LEB128s encoded.
The current state digest, 64 bytes (sha512).
timestamp as big endian 32-bit value.
Serialization of the Unit Index.
Serialization of the Access Control List.
Serialization of the Running Total.
12.2.2 Entry
The lookup key for the entry cache item is:

0x04
The literal bytes of the ledger topic.
The entry serial, LEB128s encoded.
The list elements for the value are generated as follows:

parent, literal bytes of the preceding entry digest (or zero-value if it is the first entry).
The serial number of the entry.
The local reference of the entry, by default a uuid string.
The datetime the entry was registered (i.e. signed into) the ldger.
The date or datetime of the transaction. See Timing in ledger entries.
Serializations of the entry parts of the debits, one or more. See Entry part serialization.
Serializations of the entry parts of the credits, one or more. See Entry part serialization.
The digest from each of the attachments, zero or more.
Entry parts
12.2.2.1 Entry parts
Entry parts are debit and credit items.

These are individually rencode serialized before embedded in the Entry serialization. They do not have their own lookup key.

The list elements for both have identical structure, and are generated as follows:

The account unit symbol.
The account type.
The account path.
The value of the item.
12.2.3 Entry attachment assets
The lookup key for the entry cache item is:

0x10
The literal bytes of the asset digest.
The list elements for the value are generated as follows:

The mime type string (required).
The mime encoding / charset string (required, if it has been defined).
The uuid.
The external reference.
The slug (the filename stem).
The file extension.
The description.
All elements are optional unless otherwise marked.

The file data is never stored in the cache store. File content for a digest should be retrieved consulting resolvers and lookup methods.

12.2.4 Unit Index
A collection of units of account, defining their value precision level aswell as exchange rates.

Serialization uses the rencode format, and all individual elements are elements in a list.

The unit index cache items have a number of lookup key variations, all of which have the prefix 0x08.

The values format for each variation differs.

Base unit
Ledger unit
Ledger unit momentary exchange rate
12.2.4.1 Base unit
Defines the base unit used for the ledger.

Lookup key:

0x08
The legder index reference number.
The value is the UTF-8 encoded base symbol name.

12.2.4.2 Ledger unit
Defines the default metadata for a unit.

Lookup key:

0x08
The legder index reference number.
The unit index symbol, as stored in the baseunit,Base Unit item.
Value:

Type of unit. See Real vs virtual.
Precision, as a single-byte numeric value.
Exchange rate vs base unit, LEB128s encoded integer. See Unit Index data structure.
The exchange rate defined in this item is the default exchange rate, and/or the exchange rate at the moment of ledger creation (before the first entry).

12.2.4.3 Ledger unit momentary exchange rate
Defines the exchange rate for a unit at a specific moment in time.

Lookup key:

0x08
The legder index reference number.
The unit index symbol, as stored in the baseunit,Base Unit item.
The datetime of the exchange rate snapshot as a 32-bit big-endian numeric value.
The value is the LEB128s encoded integer of the exchange rate. See Unit Index data structure, as used in Ledger unit above.

12.2.5 Access Control List
(TODO: rename)

Defines known public keys and what each key can be trusted to sign for.

The list elements are themselves lists, the latter generated as follows:

Public key, literal, hex-encoded.
The persmissions bitflag array, currently 4 bytes. literal.
12.2.6 Running Total
Keeps the state of accounts for each used unit.

The list elements are generated as follows:

The unit symbol the running totla is kept for.
The income account balance, positive or negative, LEB128s encoded.
The expense account balance, positive or negative, LEB128s encoded.
The asset account balance, positive or negative, LEB128s encoded.
The liability account balance, positive or negative, LEB128s encoded.
Appendix A XML schema
<xs:schema xmlns:xs = "http://www.w3.org/2001/XMLSchema"
targetNamespace = "http://usawa.defalsify.org/"
xmlns = "http://usawa.defalsify.org/"
elementFormDefault = "qualified">

    <xs:element name="ledger">
    	<xs:complexType>
    		<xs:sequence>
    			<xs:element name="topic" type="xs:string" />
    			<xs:element name="generated" type="xs:dateTime" />
    			<xs:element name="src" type="xs:string" />
    			<xs:element name="units" type="Units" />
    			<xs:element name="resolver" type="Resolver" minOccurs="0" maxOccurs="unbounded" />
    			<xs:element name="identity" type="Identity" minOccurs="1" maxOccurs="unbounded" />
    			<xs:element name="incoming" type="Incoming" minOccurs="0" maxOccurs="1" />
    			<xs:element name="entry" type="Entry" minOccurs="0" maxOccurs="unbounded" />
    		</xs:sequence>
    		<xs:attribute name="version" type="xs:integer" />
    		<xs:attribute name="uuid" type="xs:string" />
    	</xs:complexType>
    </xs:element>

    <xs:complexType name="Incoming">
    	<xs:sequence>
    		<xs:element name="real" type="Balance" minOccurs="1" maxOccurs="unbounded" />
    		<xs:element name="virt" type="Balance" minOccurs="0" maxOccurs="unbounded" />
    		<xs:element name="digest" type="Digest" minOccurs="1" maxOccurs="1"/>
    		<xs:element name="sig" type="Signature" minOccurs="1" maxOccurs="unbounded" />
    	</xs:sequence>
    	<xs:attribute name="serial" type="xs:nonNegativeInteger" />
    </xs:complexType>

    <xs:complexType name="Balance">
    	<xs:sequence>
    		<xs:element name="income" type="xs:integer" minOccurs="0"/>
    		<xs:element name="expense" type="xs:integer" minOccurs="0" />
    		<xs:element name="asset" type="xs:integer" />
    		<xs:element name="liability" type="xs:integer" />
    	</xs:sequence>
    	<xs:attribute name="unit" type="xs:string" />
    </xs:complexType>

    <xs:complexType name="Units">
    	<xs:sequence>
    		<xs:element name="unit" type="Unit" minOccurs="1" maxOccurs="unbounded" />
    	</xs:sequence>
    	<xs:attribute name="base" type="xs:string" />
    </xs:complexType>

    <xs:complexType name="Lookup">
    	<xs:simpleContent>
    		<xs:extension base="xs:string">
    			<xs:attribute name="method" type="xs:string" />
    		</xs:extension>
    	</xs:simpleContent>
    </xs:complexType>

    <xs:complexType name="Digest">
    	<xs:simpleContent>
    		<xs:extension base="xs:string">
    			<xs:attribute name="algo" type="xs:string" />
    		</xs:extension>
    	</xs:simpleContent>
    </xs:complexType>


    <xs:complexType name="Signature">
    	<xs:simpleContent>
    		<xs:extension base="xs:string">
    			<xs:attribute name="keyid" type="xs:string" />
    			<xs:attribute name="type" type="xs:string" />
    		</xs:extension>
    	</xs:simpleContent>
    </xs:complexType>

    <xs:complexType name="Unit">
    	<xs:sequence>
    		<xs:element name="precision" type="xs:positiveInteger" maxOccurs="1" minOccurs="1" />
    		<xs:choice>
    			<xs:element name="exchange" type="xs:positiveInteger" maxOccurs="1" minOccurs="1" />
    			<xs:sequence>
    				<xs:element name="rate" type="Rate" minOccurs="1" maxOccurs="unbounded" />
    			</xs:sequence>
    		</xs:choice>
    	</xs:sequence>
    	<xs:attribute name="sym" type="xs:string" />
    </xs:complexType>

    <xs:complexType name="Rate">
    	<xs:sequence>
    		<xs:choice>
    			<xs:element name="at" type="xs:date" />
    			<xs:element name="at" type="xs:dateTime" />
    		</xs:choice>
    		<xs:element name="vs" type="xs:string" />
    		<xs:element name="value" type="xs:integer" />
    	</xs:sequence>
    </xs:complexType>

    <xs:complexType name="Permission">
    	<xs:simpleContent>
    		<xs:extension base="xs:string">
    			<xs:attribute name="flag" type="xs:positiveInteger" />
    		</xs:extension>
    	</xs:simpleContent>

    </xs:complexType>
    <xs:complexType name="Identity">
    	<xs:sequence>
    		<xs:element name="trust" type="Permission" minOccurs="0" maxOccurs="unbounded" />
    	</xs:sequence>
    	<xs:attribute name="keyid" type="xs:string" />
    	<xs:attribute name="didtype" type="xs:string" />
    </xs:complexType>

    <xs:complexType name="Resolver">
    	<xs:simpleContent>
    		<xs:extension base="xs:string">
    			<xs:attribute name="algo" type="xs:string" />
    			<xs:attribute name="proto" type="xs:string" />
    		</xs:extension>
    	</xs:simpleContent>
    </xs:complexType>

    <xs:complexType name="Entry">
    	<xs:sequence>
    		<xs:element name="data" type="EntryData" />
    		<xs:element name="sig" type="Signature" minOccurs="1" maxOccurs="unbounded" />
    	</xs:sequence>
    	<xs:attribute name="uuid" type="xs:string" />
    </xs:complexType>

    <xs:complexType name="EntryData">
    	<xs:sequence>
    		<xs:element name="parent" type="xs:string" />
    		<xs:element name="ref" type="xs:string" />
    		<xs:element name="serial" type="xs:positiveInteger" />
    		<xs:element name="date" type="xs:date" />
    		<xs:element name="dateTimeRegistered" type="xs:dateTime" />
    		<xs:element name="debit" type="EntryPart" minOccurs="1" maxOccurs="unbounded" />
    		<xs:element name="credit" type="EntryPart" minOccurs="1" maxOccurs="unbounded" />
    		<xs:element name="attachment" type="Attachment" minOccurs="0" maxOccurs="unbounded" />
    	</xs:sequence>
    </xs:complexType>

    <xs:complexType name="EntryPart">
    	<xs:sequence>
    		<xs:element name="unit" type="xs:string" />
    		<xs:element name="account" type="xs:string" />
    		<xs:element name="amount" type="xs:nonNegativeInteger" />
    	</xs:sequence>
    	<xs:attribute name="type" type="accountType" />
    </xs:complexType>

    <xs:complexType name="Attachment">
    	<xs:sequence>
    		<xs:element name="digest" type="Digest" />
    		<xs:element name="extref" type="xs:string" minOccurs="0" maxOccurs="1" />
    		<xs:element name="filename" type="xs:string" minOccurs="0" maxOccurs="1" />
    		<xs:element name="description" type="xs:string" minOccurs="0" maxOccurs="1" />
    		<xs:element name="lookup" type="Lookup" minOccurs="0" maxOccurs="unbounded" />
    		<xs:element name="sig" type="Signature" minOccurs="0" maxOccurs="unbounded" />
    	</xs:sequence>
    	<xs:attribute name="mime" type="xs:string" />
    	<xs:attribute name="uuid" type="xs:string" />
    </xs:complexType>

    <xs:simpleType name="accountType" final="restriction">
    	<xs:restriction base="xs:string">
    		<xs:enumeration value="income" />
    		<xs:enumeration value="expense" />
    		<xs:enumeration value="asset" />
    		<xs:enumeration value="liability" />
    	</xs:restriction>
    </xs:simpleType>

</xs:schema>
Appendix B Example XML
The two following examples are of the same ledger, containing two entries.

The first displays header and entries from the initial (zero) state. It lists two entries.

The second displays header and entries for the ledger state after the first entry added. It lists one entry.

The third displays header for the ledger state after last entry added. It lists zero entries.

Ledger from initial state
B.1 Ledger from initial state

<?xml version="1.0"?>
<ledger xmlns="http://usawa.defalsify.org/" version="1">
  <topic>66a739edb189684585bde211f9c29f3a47616584cbe82175f88cb4a6329f9748aea04553db62e5b1bfbd7d121356e91fe2c6142a3d2ec9664099d0be203b87e4</topic>
  <generated>2026-02-14T09:55:37Z</generated>
  <src>defalsify.org</src>
  <units base="BTC">
    <unit sym="BTC">
      <precision>2</precision>
      <exchange>1000000000</exchange>
    </unit>
  </units>
  <identity keyid="3b54648d60bb8a5b9e84fa0057f79b3a5996e511682e80176dc948dcbff5a4fc" didtype="usawa"/>
  <incoming serial="0">
    <real unit="BTC">
      <income>13370000</income>
      <expense>421300</expense>
      <asset>13370000</asset>
      <liability>421300</liability>
    </real>
    <digest algo="sha512">00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000</digest>
    <sig keyid="3b54648d60bb8a5b9e84fa0057f79b3a5996e511682e80176dc948dcbff5a4fc" type="ed25519">5f05a6c2d7f9b9f9a391ef6d6ea45baf813f1cead8aa647b6168b855d8300ed8e99c952142e08e8ac34ba5680e49ae1eabb98881f62429ec785f2057ff08b809</sig>
  </incoming>
  <entry>
    <data>
      <parent>00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000</parent>
      <ref>6b4fb8cf-ae86-42c4-a51e-fe344a25c4ea</ref>
      <serial>1</serial>
      <date>2026-02-14</date>
      <dateTimeRegistered>2026-02-14T09:09:31Z</dateTimeRegistered>
      <description>Foobar</description>
      <debit type="income">
        <unit>BTC</unit>
        <account>general</account>
        <amount>-13370000</amount>
      </debit>
      <credit type="asset">
        <unit>BTC</unit>
        <account>general</account>
        <amount>13370000</amount>
      </credit>
      <attachment mime="application/xml" uuid="b221358b-c6b8-433c-8ea2-14b5cb282f15">
        <digest algo="sha256">77473684a53bd344add4f55f66432e56955a134dda637e3021f4f2592ffe717b</digest>
        <filename>test.xml</filename>
      </attachment>
      <attachment mime="text/plain" uuid="cb3f94e9-98d9-4f2a-9ff6-86e32ec02148">
        <digest algo="sha256">fb981668c18a279e285fc4d83fba1e836cc84dd4daa73c9697d3cfd2d8aca6e0</digest>
        <filename>LICENSE</filename>
      </attachment>
    </data>
    <sig type="ed25519" keyid="3b54648d60bb8a5b9e84fa0057f79b3a5996e511682e80176dc948dcbff5a4fc">f2a099adf8f5c8da17a4ddc0c3e65fc4f868da2c038691ff01311ce3018e7a65c7090fb2e312a283340b75f7c821134a3613c890c52f27c956a51010cf8d1b06</sig>
  </entry>
  <entry>
    <data>
      <parent>d2ec3d9132d40ce747a66049921fe864907e8ed8730d289a4c54bfcd6a9b8f3adcdead00f5c03cf4f5348fde609254461b16c78e1b482e05ff26281a58c76fc2</parent>
      <ref>044e45ca-07b0-4496-bb32-61107f7c1796</ref>
      <serial>2</serial>
      <date>2026-02-14</date>
      <dateTimeRegistered>2026-02-14T09:10:14Z</dateTimeRegistered>
      <description>Barbarbar</description>
      <debit type="expense">
        <unit>BTC</unit>
        <account>luxury</account>
        <amount>-421300</amount>
      </debit>
      <credit type="liability">
        <unit>BTC</unit>
        <account>creditcard</account>
        <amount>421300</amount>
      </credit>
    </data>
    <sig type="ed25519" keyid="3b54648d60bb8a5b9e84fa0057f79b3a5996e511682e80176dc948dcbff5a4fc">425ae11c2d1808873c2da336a9c26386b6e45dd327f599186cca2766248bde62b38473e8a271119a6c382fa620f4c5a6de3471c2032824f76299360ef9e00009</sig>
  </entry>
</ledger>
Footnotes
(1)
nostr is an ownerless, client- and server-agnostic protocol for publishing arbitrary content ("notes and other stuff"): https://nostr.com/

(2)
A list of EVM chains: https://chainlist.org/

(3)
DID v1.0: https://www.w3.org/TR/did-1.0/

(4)
Note that uuid should not be used alone, as the value domain may carry the risk of collisions
